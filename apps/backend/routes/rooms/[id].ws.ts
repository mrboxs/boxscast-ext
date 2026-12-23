import { z } from 'zod'
import {
	defineRoom,
	type RoomController,
	type WebSocketConnection,
} from 'void/ws'
import {
	activeSessions,
	initialConfig,
	consumeEditorTicket,
	issueEditorTicket,
	readConfig,
	saveConfig,
} from '../../server/room-config'
import {
	defaults,
	illustrated,
	type Appearance,
} from '@boxscast/shared/appearance'
import {
	exchange,
	grantAccess,
	migratePublisher,
	revoke,
	sessionSeconds,
} from '../../server/pairing'
import { recover, rotateViewer, seal, type Keys } from '../../server/viewer'
import { allowedOrigin, digest } from '../../server/credentials'
import {
	clientMessage,
	serverMessage,
	type ServerMessage,
	type LegacyTrack,
} from '@boxscast/shared/protocol'
import { dueKey, registerRoom, retentionMs } from '../../server/retention'
import { pauseStart, positionAt } from '@boxscast/shared/playback'

const maxViewers = 8
const maxEditors = 8
const maxConfigUpdatesPerSecond = 10
const maxPending = 4
const spotifyConnections = new Set<string>()

// Active timers keep a Durable Object from hibernating. Never persist timer IDs.
const deadlines = new Map<string, ReturnType<typeof setTimeout>>()
function clearDeadline(id: string) {
	clearTimeout(deadlines.get(id))
	deadlines.delete(id)
	spotifyConnections.delete(id)
}

type Subscriber = {
	protocol?: 2
	savedAppearance?: Appearance
} & (
	| { role: 'viewer' }
	| {
			role: 'editor'
			sessionDigest: string
			expiresAt: number
			windowStart: number
			count: number
	  }
)
type Peer =
	| {
			role: 'publisher'
			protocol?: 2
			track: LegacyTrack | null
			pausedSince?: number
			sequence: number
			windowStart: number
			count: number
	  }
	| Subscriber
function peer(state: unknown) {
	// Only this room writes socket attachments.
	return state as Peer | null | undefined
}

type Room = RoomController<ServerMessage>

function activePeer(value: unknown, now: number) {
	const state = peer(value)
	return state && (state.role !== 'editor' || state.expiresAt > now)
}

function currentPublisher(room: Room) {
	for (const client of room.getConnections()) {
		const state = peer(client.state)
		if (state?.role === 'publisher') return state
	}
}

function snapshot(
	subscriber: Subscriber,
	track: LegacyTrack | null,
	pausedSince?: number
): ServerMessage {
	if (!track) return { type: 'playback', track: null }
	const now = Date.now()
	const { appearance, ...metadata } = track
	const projected = {
		...metadata,
		positionMs: positionAt(track, now),
		updatedAt: now,
	}
	const ageMs = Math.max(0, now - track.updatedAt)
	const pausedForMs = track.playing
		? undefined
		: Math.max(0, now - (pausedSince ?? track.updatedAt))
	if (subscriber.protocol === 2) {
		return { type: 'playback', track: projected, ageMs, pausedForMs }
	}
	// Existing viewers use ageMs for both pause and playback deadlines.
	return {
		type: 'playback',
		ageMs: pausedForMs ?? ageMs,
		track: {
			...projected,
			appearance: subscriber.savedAppearance ?? appearance,
		},
	}
}

type RoomSource = { room: Room; storage: DurableObjectStorage }

// Legacy rooms may have no cleanup index entry. Finish the cross-room RPC
// before admitting a socket or computing a deadline from the current peers.
async function ensureIndexed(storage: DurableObjectStorage, id: string) {
	if ((await storage.get('expiresAt')) !== undefined) return
	// Concurrent first joins and RPC retries must target the same index key.
	const firstCheck = await storage.transaction(async (tx) => {
		const existing = await tx.get<number>('firstCheck')
		if (existing !== undefined) return existing
		const at = Date.now() + retentionMs
		await tx.put('firstCheck', at)
		return at
	})
	await registerRoom(id, firstCheck)
	await storage.transaction(async (tx) => {
		if ((await tx.get('expiresAt')) === undefined) {
			await tx.put('expiresAt', firstCheck)
		}
	})
}

// Socket admission and deadline calculation must not be separated by an await.
function retentionDeadline(room: Room, closingId?: string) {
	let lastActive = Date.now()
	for (const client of room.getConnections()) {
		if (client.id === closingId) continue
		const state = peer(client.state)
		if (!state) continue
		if (state.role !== 'editor') return
		lastActive = Math.max(lastActive, state.expiresAt)
	}
	return lastActive + retentionMs
}

async function updateRetention(
	{ room, storage }: RoomSource,
	closingId?: string
) {
	const deadline = retentionDeadline(room, closingId)
	if (deadline !== undefined) await storage.put('expiresAt', deadline)
}

async function forEachSubscriber(
	{ room, storage }: RoomSource,
	deliver: (
		client: WebSocketConnection<ServerMessage>,
		state: Subscriber
	) => Promise<void>
) {
	let sessions: Awaited<ReturnType<typeof activeSessions>> | null | undefined
	for (const client of room.getConnections()) {
		const state = peer(client.state)
		if (!state || state.role === 'publisher') continue
		if (state.role === 'editor') {
			if (sessions === undefined) {
				sessions = await activeSessions(storage).catch(() => null)
			}
			if (!sessions) {
				client.close(1011, 'Editor unavailable')
				continue
			}
			if (
				state.expiresAt <= Date.now() ||
				!sessions.some((s) => s.digest === state.sessionDigest)
			) {
				client.setState(null)
				client.close(4401, 'Editor session expired')
				continue
			}
		}
		// A closing socket must not interrupt delivery to the rest of the room.
		try {
			await deliver(client, state)
		} catch {
			client.close(1011, 'Room sync interrupted')
		}
	}
}

async function publish(
	source: RoomSource,
	track: LegacyTrack | null,
	pausedSince?: number,
	appearanceChanged = false
) {
	await forEachSubscriber(source, async (client, state) => {
		if (state.protocol === 2 && !state.savedAppearance && appearanceChanged) {
			await client.send({
				type: 'config.snapshot',
				...initialConfig,
				config: { schemaVersion: 1, appearance: track?.appearance ?? defaults },
			})
		}
		await client.send(snapshot(state, track, pausedSince))
	})
}

async function presence(
	source: RoomSource,
	connected: boolean,
	resetAppearance: boolean
) {
	await forEachSubscriber(source, async (client, state) => {
		if (resetAppearance && state.protocol === 2 && !state.savedAppearance) {
			await client.send({ type: 'config.snapshot', ...initialConfig })
		}
		if (state.role === 'editor') {
			await client.send({ type: 'publisher.status', connected })
		}
	})
}

async function broadcastConfig(
	source: RoomSource,
	update: Extract<ServerMessage, { type: 'config.updated' }>,
	deferFor?: string
) {
	const current = currentPublisher(source.room)
	await forEachSubscriber(source, async (client, state) => {
		// Cache committed appearance in hibernating sockets for legacy playback.
		state.savedAppearance = update.config.appearance
		client.setState(state)
		if (client.id === deferFor) return
		if (state.protocol === 2) await client.send(update)
		else if (
			current?.track &&
			(!current.track.playing ||
				positionAt(current.track, Date.now()) < current.track.durationMs)
		) {
			await client.send(snapshot(state, current.track, current.pausedSince))
		}
	})
}

function disconnectViewers(room: Room) {
	for (const client of room.getConnections()) {
		if (peer(client.state)?.role === 'viewer') {
			client.setState(null)
			client.close(4401, 'URL revoked')
		}
	}
}

async function pruneEditors(ctx: RoomSource) {
	const sessions = await activeSessions(ctx.storage)
	let revoked = false
	for (const client of ctx.room.getConnections()) {
		const state = peer(client.state)
		if (
			state?.role === 'editor' &&
			!sessions.some((s) => s.digest === state.sessionDigest)
		) {
			revoked ||= state.expiresAt > Date.now()
			client.setState(null)
			client.close(4401, 'Editor session expired')
		}
	}
	if (revoked) await updateRetention(ctx)
}

export default defineRoom({
	messages: { client: clientMessage, server: serverMessage },
	actions: {
		async pair(ctx, grantHash: string, previous: string) {
			const { room, storage, params } = ctx
			const grant = await storage.get<{ hash: string; expiresAt: number }>(
				'grant'
			)
			if (grant?.hash !== grantHash || grant.expiresAt <= Date.now()) {
				return null
			}
			// One expiry sweep per room, independent of its 90-day retention check.
			if (!(await storage.get('editorCheck'))) {
				const at = grant.expiresAt + sessionSeconds * 1000
				await registerRoom('editors:' + params.id, at)
				await storage.put('editorCheck', at)
			}
			const result = await exchange(
				storage,
				grantHash,
				previous,
				(id) => peer(room.getConnection(id)?.state)?.role === 'publisher'
			)
			if (result) await pruneEditors(ctx)
			return result
		},
		async expireEditors(ctx) {
			await pruneEditors(ctx)
			return ctx.storage.transaction(async (tx) => {
				const active = await activeSessions(tx)
				await tx.put('editorSessions', active)
				if (active.length === 0) {
					await tx.delete('editorCheck')
					return null
				}
				return Math.min(...active.map((s) => s.expiresAt))
			})
		},
		async logout(ctx, hash: string, all: boolean) {
			const result = await revoke(ctx.storage, hash, all)
			if (result) await pruneEditors(ctx)
			return result
		},
		async copyViewer(ctx, hash: string) {
			return recover(ctx, hash)
		},
		async resetViewer(ctx, hash: string) {
			const result = await rotateViewer(ctx, hash)
			if (typeof result === 'string') return result
			disconnectViewers(ctx.room)
			await forEachSubscriber(ctx, async (client, state) => {
				if (state.role === 'editor') {
					await client.send({ type: 'viewer.changed' })
				}
			})
			return 'ok' as const
		},
		async editorTicket({ storage }, sessionDigest: string) {
			return issueEditorTicket(storage, sessionDigest)
		},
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
			// An early editor disconnect can shorten the deadline to 90 days
			// from disconnect. Keep the next check early enough without re-enqueuing.
			if (expiresAt > now) return Math.min(expiresAt, now + retentionMs)
			if (
				[...room.getConnections()].some((client) =>
					activePeer(client.state, now)
				)
			) {
				return now + retentionMs
			}
			await storage.deleteAll()
			return null
		},
		async initialize(
			{ storage, params, env },
			publisher: string,
			viewerToken: string
		) {
			const viewer = await digest(viewerToken)
			const recovery = await seal(
				params.id,
				0,
				viewerToken,
				env.BOXSCAST_RECOVERY_KEY_V1
			)
			if (await storage.get('keys')) throw new Error('Room already exists')
			const expiresAt = Date.now() + retentionMs
			await registerRoom(params.id, expiresAt)
			await storage.put({
				keys: { publisher, viewer, generation: 0, recovery },
				expiresAt,
			})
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
	onConnect({ connection, room, request }) {
		// Count after acceptance so simultaneous upgrades see each other.
		const waiting = [...room.getConnections()].filter((client) => !client.state)
		if (waiting.length > maxPending) return connection.close(4429, 'Room busy')
		const id = connection.id
		const origin = request.headers.get('Origin')
		if (
			origin === 'https://xpui.app.spotify.com' ||
			origin === 'https://open.spotify.com'
		) {
			spotifyConnections.add(id)
		}
		deadlines.set(
			id,
			setTimeout(() => {
				deadlines.delete(id)
				spotifyConnections.delete(id)
				const pending = room.getConnection(id)
				if (pending && !pending.state) {
					pending.close(4401, 'Authentication timeout')
				}
			}, 8000)
		)
	},
	async onMessage(ctx, event) {
		const { room, connection, storage } = ctx
		const state = peer(connection.state)
		if (deadlines.has(connection.id) && event.type === 'auth') {
			const spotify = spotifyConnections.has(connection.id)
			clearDeadline(connection.id)
			// Claim the one authentication attempt before awaiting the digest.
			connection.setState(null)
			const hash = await digest(event.token)
			const keys = await storage.get<Keys>('keys')
			if (!keys) return connection.close(4401, 'Room expired')
			if (!room.getConnection(connection.id)) {
				return connection.close(4401, 'Invalid session')
			}
			const { protocol } = event
			if (hash !== keys.publisher) {
				if (spotify) return connection.close(4403, 'Publisher only')
				let subscriber: Subscriber
				if (hash === keys.viewer) {
					subscriber = { role: 'viewer', protocol }
				} else {
					try {
						const session =
							protocol === 2 ? await consumeEditorTicket(storage, hash) : null
						if (!session) return connection.close(4401, 'Invalid session')
						await ensureIndexed(storage, ctx.params.id)
						subscriber = {
							role: 'editor',
							protocol,
							...session,
							count: 0,
							windowStart: Date.now(),
						}
					} catch {
						// The auth timer has already been cleared. Free the pending slot.
						return connection.close(1011, 'Editor unavailable')
					}
				}
				const config = await readConfig(storage).catch(() => null)
				if (!config) return connection.close(1011, 'Configuration unavailable')
				// Rotation can revoke the credential while the snapshot loads.
				if (
					subscriber.role === 'viewer' &&
					(await storage.get<Keys>('keys'))?.viewer !== hash
				) {
					return connection.close(4401, 'URL revoked')
				}
				if (subscriber.role === 'editor') {
					const { sessionDigest } = subscriber
					const sessions = await activeSessions(storage).catch(() => null)
					if (!sessions) return connection.close(1011, 'Editor unavailable')
					if (!sessions.some((s) => s.digest === sessionDigest)) {
						return connection.close(4401, 'Editor session expired')
					}
				}
				if (!room.getConnection(connection.id)) return
				const role = subscriber.role
				const limit = role === 'viewer' ? maxViewers : maxEditors
				const peers = [...room.getConnections()].filter(
					(client) =>
						peer(client.state)?.role === role &&
						activePeer(client.state, Date.now())
				)
				if (peers.length >= limit) {
					return connection.close(4429, 'Connection limit reached')
				}
				const current = currentPublisher(room)
				if (config.revision > 0) {
					subscriber.savedAppearance = config.config.appearance
				}
				connection.setState(subscriber)
				if (role === 'editor') await updateRetention(ctx)
				await connection.send({
					type: 'ready',
					role: subscriber.role,
					protocol,
				})
				if (protocol === 2) {
					const appearance =
						subscriber.savedAppearance ?? current?.track?.appearance ?? defaults
					await connection.send({
						type: 'config.snapshot',
						...config,
						config: { schemaVersion: 1, appearance },
					})
					if (subscriber.role === 'editor') {
						await connection.send({
							type: 'publisher.status',
							connected: !!current,
						})
					}
				}
				return connection.send(
					snapshot(subscriber, current?.track ?? null, current?.pausedSince)
				)
			}
			let replacedPaused = false
			let replacedAppearance = false
			for (const client of room.getConnections()) {
				const previous = peer(client.state)
				if (previous?.role === 'publisher') {
					replacedPaused = previous.track?.playing === false
					replacedAppearance = !!previous.track?.appearance
					client.setState(null)
					client.close(4409, 'Publisher replaced')
				}
			}
			connection.setState({
				role: 'publisher',
				protocol,
				sequence: 0,
				track: null,
				count: 0,
				windowStart: Date.now(),
			})
			// Reset the viewer's pause clock even if the new publisher sends the same track.
			if (replacedPaused) await publish(ctx, null)
			await presence(ctx, true, replacedAppearance)
			return connection.send({
				type: 'ready',
				role: 'publisher',
				protocol,
				pairing: true,
				migration: protocol === 2 ? !keys.migrated : undefined,
			})
		}
		if (event.type === 'config.update') {
			if (state?.role !== 'editor') return connection.close(4403, 'Forbidden')
			const now = Date.now()
			if (state.expiresAt <= now) {
				return connection.close(4401, 'Editor session expired')
			}
			if (now - state.windowStart >= 1000) {
				state.count = 0
				state.windowStart = now
			}
			if (++state.count > maxConfigUpdatesPerSecond) {
				return connection.close(4429, 'Too many updates')
			}
			connection.setState(state)
			const { requestId } = event
			const { appearance } = event.config
			const normalized =
				appearance.accent === 'original' && !illustrated(appearance.theme)
			if (normalized) event.config.appearance = { ...appearance, accent: null }
			let result
			try {
				result = await saveConfig(storage, state.sessionDigest, event)
			} catch {
				return connection.send({ type: 'config.error', requestId })
			}
			if (!result || state.expiresAt <= Date.now()) {
				connection.setState(null)
				connection.close(4401, 'Editor session expired')
				if (!result || result.type === 'config.conflict') return
			}
			if (result.type === 'config.conflict') {
				return connection.send({ ...result, requestId })
			}
			await broadcastConfig(ctx, result, normalized ? connection.id : undefined)
			if (
				peer(connection.state)?.role === 'editor' &&
				state.expiresAt > Date.now()
			) {
				await connection.send({
					type: 'config.saved',
					requestId,
					revision: result.revision,
				})
				// V1 restores the submitted draft on acknowledgement. Send Auto last.
				if (normalized) await connection.send(result)
			}
			return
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
		if (
			event.type === 'pair' ||
			event.type === 'rotate' ||
			event.type === 'migrate'
		) {
			connection.setState(state)
			const connected = () =>
				peer(room.getConnection(connection.id)?.state)?.role === 'publisher'
			if (event.type === 'migrate') {
				if (state.protocol !== 2) {
					return connection.close(4403, 'Upgrade required')
				}
				try {
					const update = await migratePublisher(
						ctx,
						connected,
						event.viewerToken,
						event.appearance
					)
					if (update) await broadcastConfig(ctx, update)
					if (connected()) await connection.send({ type: 'migrated' })
				} catch {
					connection.close(1011, 'Migration unavailable')
				}
				return
			}
			if (event.type === 'pair') {
				const grant = await grantAccess(
					ctx,
					connection.id,
					connected,
					event.viewerToken
				).catch(() => null)
				if (connected()) {
					await connection.send(
						grant ? { type: 'pair.granted', grant } : { type: 'pair.error' }
					)
				}
				return
			}
			// Only unpaired legacy installations can still rotate from Spotify.
			const result = await rotateViewer(ctx, connected)
			if (result === 'cooldown') {
				return connection.close(4429, 'URL reset cooldown')
			}
			if (typeof result === 'string') {
				return connection.close(4403, 'Dashboard required')
			}
			disconnectViewers(room)
			if (connected()) await connection.send({ type: 'rotated', ...result })
			return
		}
		if (event.sequence <= state.sequence) {
			connection.setState(state)
			return
		}
		if (state.protocol === 2 && event.track?.appearance) {
			return connection.close(4403, 'Metadata only')
		}
		const track = event.track && { ...event.track, updatedAt: now }
		const pausedSince = pauseStart(state.track, track, state.pausedSince)
		connection.setState({
			...state,
			track,
			pausedSince,
			sequence: event.sequence,
		})
		await publish(
			ctx,
			track,
			pausedSince,
			JSON.stringify(track?.appearance) !==
				JSON.stringify(state.track?.appearance)
		)
	},
	async onClose(ctx) {
		const { connection, params } = ctx
		clearDeadline(connection.id)
		const state = peer(connection.state)
		if (!activePeer(state, Date.now())) return
		if (state?.role === 'publisher') {
			await publish(ctx, null)
			await presence(ctx, false, !!state.track?.appearance)
		}
		if (retentionDeadline(ctx.room, connection.id) === undefined) return
		await ensureIndexed(ctx.storage, params.id)
		await updateRetention(ctx, connection.id)
	},
})
