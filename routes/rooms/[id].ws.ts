import { defineRoom, type RoomController } from 'void/ws'
import { z } from 'zod'
import { allowedOrigin, digest, token } from '../../server/credentials'
import {
	clientMessage,
	serverMessage,
	type ServerMessage,
	type LegacyTrack,
} from '../../shared/protocol'
import { dueKey, registerRoom, retentionMs } from '../../server/retention'
import { pauseStart, positionAt } from '../../shared/playback'

const maxViewers = 8
const maxPending = 4
const resetCooldownMs = 5000

// Active timers keep a Durable Object from hibernating. Never persist timer IDs.
const deadlines = new Map<string, ReturnType<typeof setTimeout>>()
function clearDeadline(id: string) {
	clearTimeout(deadlines.get(id))
	deadlines.delete(id)
}

type Keys = { publisher: string; viewer: string; rotatedAt?: number }
type Peer =
	| {
			role: 'publisher'
			track: LegacyTrack | null
			pausedSince?: number
			sequence: number
			windowStart: number
			count: number
	  }
	| { role: 'viewer' }
function peer(state: unknown) {
	// Only this room writes socket attachments.
	return state as Peer | null | undefined
}

function snapshot(track: LegacyTrack | null, pausedSince?: number) {
	const now = Date.now()
	return {
		type: 'playback' as const,
		// Legacy viewers use ageMs for the pause deadline, even after a seek.
		ageMs: track
			? Math.max(0, now - (pausedSince ?? track.updatedAt))
			: undefined,
		track: track && {
			...track,
			positionMs: positionAt(track, now),
			updatedAt: now,
		},
	}
}

async function publish(
	room: RoomController<ServerMessage>,
	track: LegacyTrack | null,
	pausedSince?: number
) {
	const event = snapshot(track, pausedSince)
	for (const client of room.getConnections()) {
		if (peer(client.state)?.role === 'viewer') await client.send(event)
	}
}

export default defineRoom({
	messages: { client: clientMessage, server: serverMessage },
	actions: {
		async schedule({ storage }, id: string, at: number) {
			await storage.put(dueKey(id, at), id)
		},
		async due({ storage }, now: number) {
			const entries = await storage.list<string>({
				prefix: 'due:',
				end: dueKey('', now + 1),
				limit: 40,
			})
			return [...entries]
		},
		async finish(
			{ storage },
			checked: Array<{ key: string; id: string; next: number | null }>
		) {
			await storage.transaction(async (txn) => {
				for (const { id, next } of checked) {
					if (next !== null) await txn.put(dueKey(id, next), id)
				}
				await txn.delete(checked.map((item) => item.key))
			})
		},
		async expire({ storage, room }, now: number): Promise<number | null> {
			const expiresAt = await storage.get<number>('expiresAt')
			if (expiresAt === undefined) return null
			if (expiresAt > now) return expiresAt
			if (
				[...room.getConnections()].some((client) => peer(client.state)?.role)
			) {
				return now + retentionMs
			}
			await storage.deleteAll()
			return null
		},
		async initialize({ storage, params }, publisher: string, viewer: string) {
			if (await storage.get('keys')) throw new Error('Room already exists')
			const expiresAt = Date.now() + retentionMs
			await registerRoom(params.id, expiresAt)
			await storage.put({ keys: { publisher, viewer }, expiresAt })
		},
	},
	async onBeforeConnect({ request, params, env }) {
		if (!allowedOrigin(request) || !z.uuid().safeParse(params.id).success) {
			return new Response(null, { status: 403 })
		}
		const { success } = await env.SOCKET_LIMIT.limit({
			key: request.headers.get('CF-Connecting-IP') ?? 'local',
		})
		if (!success) return new Response(null, { status: 429 })
	},
	onConnect({ connection, room }) {
		// Count after acceptance so simultaneous upgrades see each other.
		const waiting = [...room.getConnections()].filter((client) => !client.state)
		if (waiting.length > maxPending) return connection.close(4429, 'Room busy')
		const id = connection.id
		deadlines.set(
			id,
			setTimeout(() => {
				deadlines.delete(id)
				const pending = room.getConnection(id)
				if (pending && !pending.state) {
					pending.close(4401, 'Authentication timeout')
				}
			}, 8000)
		)
	},
	async onMessage({ room, connection, storage }, event) {
		const state = peer(connection.state)
		if (deadlines.has(connection.id) && event.type === 'auth') {
			clearDeadline(connection.id)
			// Claim the one authentication attempt before awaiting the digest.
			connection.setState(null)
			const hash = await digest(event.token)
			const keys = await storage.get<Keys>('keys')
			if (!keys) return connection.close(4401, 'Room expired')
			if (!room.getConnection(connection.id)) {
				return connection.close(4401, 'Invalid session')
			}
			if (hash === keys.viewer) {
				const viewers = [...room.getConnections()].filter(
					(client) => peer(client.state)?.role === 'viewer'
				)
				if (viewers.length >= maxViewers) {
					return connection.close(4429, 'Viewer limit reached')
				}
				connection.setState({ role: 'viewer' })
				await connection.send({ type: 'ready', role: 'viewer' })
				for (const client of room.getConnections()) {
					const current = peer(client.state)
					if (current?.role === 'publisher') {
						return connection.send(snapshot(current.track, current.pausedSince))
					}
				}
				return connection.send(snapshot(null))
			}
			if (hash !== keys.publisher) {
				return connection.close(4401, 'Invalid session')
			}
			let replacedPaused = false
			for (const client of room.getConnections()) {
				const previous = peer(client.state)
				if (previous?.role === 'publisher') {
					replacedPaused = previous.track?.playing === false
					client.setState(null)
					client.close(4409, 'Publisher replaced')
				}
			}
			connection.setState({
				role: 'publisher',
				sequence: 0,
				track: null,
				count: 0,
				windowStart: Date.now(),
			})
			// Reset the viewer's pause clock even if the new publisher sends the same track.
			if (replacedPaused) await publish(room, null)
			return connection.send({ type: 'ready', role: 'publisher' })
		}
		if (state?.role !== 'publisher' || event.type === 'auth') {
			return connection.close(4403, 'Forbidden')
		}
		const now = Date.now()
		if (now - state.windowStart >= 1000) {
			state.windowStart = now
			state.count = 0
		}
		if (++state.count > 20) return connection.close(4429, 'Too many messages')
		if (event.type === 'rotate') {
			connection.setState(state)
			const viewerToken = token()
			const viewer = await digest(viewerToken)
			const keys = await storage.get<Keys>('keys')
			if (!keys || peer(connection.state)?.role !== 'publisher') {
				return connection.close(4401, 'Invalid session')
			}
			if (
				keys.rotatedAt !== undefined &&
				now - keys.rotatedAt < resetCooldownMs
			) {
				return connection.close(4429, 'URL reset cooldown')
			}
			await storage.put('keys', { ...keys, viewer, rotatedAt: now })
			for (const client of room.getConnections()) {
				if (peer(client.state)?.role === 'viewer') {
					client.setState(null)
					client.close(4401, 'URL revoked')
				}
			}
			return connection.send({ type: 'rotated', viewerToken })
		}
		if (event.sequence <= state.sequence) {
			connection.setState(state)
			return
		}
		const track = event.track && { ...event.track, updatedAt: now }
		const pausedSince = pauseStart(state.track, track, state.pausedSince)
		connection.setState({
			...state,
			track,
			pausedSince,
			sequence: event.sequence,
		})
		await publish(room, track, pausedSince)
	},
	async onClose({ connection, room, storage, params }) {
		clearDeadline(connection.id)
		const role = peer(connection.state)?.role
		if (!role) return
		if (role === 'publisher') await publish(room, null)
		if (
			[...room.getConnections()].some(
				(client) => client.id !== connection.id && peer(client.state)?.role
			)
		) {
			return
		}
		const expiresAt = Date.now() + retentionMs
		// Existing rooms join the index on their first authenticated disconnect.
		if ((await storage.get('expiresAt')) === undefined) {
			await registerRoom(params.id, expiresAt)
		}
		await storage.put('expiresAt', expiresAt)
	},
})
