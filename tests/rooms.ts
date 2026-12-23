/// <reference types="node" />
// Run against a live Void server with vpx tests/rooms.ts [origin | --restart].
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { get } from 'node:http'
import { z } from 'zod'
import { defaults } from '@boxscast/shared/appearance'
import { localServer } from '../scripts/local-origin'
import { roomClient, waitForRestart } from './room-client'

const target = process.argv.at(2)
const restart = target === '--restart'
if (restart && !process.stdin.isTTY) {
	throw new Error('--restart needs an interactive terminal')
}
const local = target === undefined || restart
const {
	origin,
	protocol: scheme,
	hostname,
} = new URL(local ? localServer().origin : target)
assert(
	scheme === 'https:' ||
		(scheme === 'http:' && ['127.0.0.1', 'localhost'].includes(hostname))
)
const { create, join, close } = roomClient(origin)

// WebSocket hides the HTTP status of a rejected upgrade.
async function expectForbiddenUpgrade(id: string, source: string) {
	const status = await new Promise<number | undefined>((resolve, reject) => {
		get(
			origin + '/rooms/' + id,
			{
				signal: AbortSignal.timeout(10000),
				headers: {
					Origin: source,
					Connection: 'Upgrade',
					Upgrade: 'websocket',
					'Sec-WebSocket-Version': '13',
					'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
				},
			},
			(response) => {
				response.resume()
				resolve(response.statusCode)
			}
		)
			.on('upgrade', (_, socket) => {
				socket.destroy()
				reject(new Error('Unexpected room upgrade'))
			})
			.on('error', reject)
	})
	assert.equal(status, 403)
}

try {
	const denied = await fetch(origin + '/api/sessions', {
		method: 'POST',
		headers: { Origin: 'https://example.invalid' },
	})
	assert.equal(denied.status, 403)
	const a = await create()
	const b = await create()
	assert.notEqual(a.id, b.id)
	if (local) {
		const http = await fetch(origin + '/rooms/' + a.id)
		assert.equal(http.status, 426)
		assert.equal(await http.text(), 'Upgrade Required')
		await expectForbiddenUpgrade(a.id, 'https://example.invalid')
		await expectForbiddenUpgrade('invalid-id', origin)
		const malformed = await join(a.id)
		malformed.sendText('{')
		await malformed.expectClose(1007)
		await (await join(a.id, 'too-short')).expectClose(1007)
		await (await join(a.id, 'x'.repeat(72))).expectClose(4401)
	}
	// A viewer can join before Spotify starts but cannot reset the URL.
	const early = await join(a.id, a.viewerToken)
	assert.deepEqual(await early.next(), { type: 'ready', role: 'viewer' })
	assert.deepEqual(await early.next(), { type: 'playback', track: null })
	early.send({ type: 'rotate' })
	await early.expectClose(4403)
	const publisher = await join(a.id, a.publisherToken)
	assert.deepEqual(await publisher.next(), {
		type: 'ready',
		role: 'publisher',
		pairing: true,
	})
	const track = {
		id: 'spotify:track:example',
		title: 'Test',
		artist: 'Example',
		artworkId: 'a'.repeat(40),
		appearance: { ...defaults, theme: 'Liquid Glass', hideAfter: 10 },
		positionMs: 1000,
		durationMs: 90000,
		updatedAt: 0,
		playing: false,
	}
	const update = { type: 'playback', track, sequence: 1 }
	publisher.send(update)
	const stranger = await join(a.id, b.viewerToken)
	await stranger.expectClose(4401)
	const viewer = await join(a.id, a.viewerToken)
	assert.deepEqual(await viewer.next(), { type: 'ready', role: 'viewer' })
	const snapshot = await viewer.next()
	assert(snapshot.type === 'playback' && snapshot.track?.title === 'Test')
	assert.equal(snapshot.track.artworkId, track.artworkId)
	assert.deepEqual(snapshot.track.appearance, track.appearance)
	// A paused seek and appearance edit must not restart the hide delay.
	assert(snapshot.ageMs !== undefined)
	const pausedSince = snapshot.track.updatedAt - snapshot.ageMs
	const modern = await join(a.id, a.viewerToken, 2)
	assert.deepEqual(await modern.next(), {
		type: 'ready',
		role: 'viewer',
		protocol: 2,
	})
	const config = await modern.next()
	assert(config.type === 'config.snapshot' && config.revision === 0)
	assert.deepEqual(config.config.appearance, track.appearance)
	const metadata = await modern.next()
	assert(
		metadata.type === 'playback' && metadata.track && !metadata.track.appearance
	)
	publisher.send({ ...update, track: null })
	publisher.send({
		...update,
		sequence: 2,
		track: { ...track, title: 'Next', positionMs: 42000, appearance: defaults },
	})
	const next = await viewer.next()
	assert(next.type === 'playback' && next.track?.title === 'Next')
	assert.deepEqual(next.track.appearance, defaults)
	assert(next.ageMs !== undefined)
	assert.equal(next.track.updatedAt - next.ageMs, pausedSince)
	const edited = await modern.next()
	assert(edited.type === 'config.snapshot')
	assert.deepEqual(edited.config.appearance, defaults)
	const seekPaused = await modern.next()
	assert(
		seekPaused.type === 'playback' &&
			seekPaused.track &&
			seekPaused.pausedForMs !== undefined
	)
	assert.equal(seekPaused.track.updatedAt - seekPaused.pausedForMs, pausedSince)
	modern.send({
		type: 'config.update',
		requestId: 'denied',
		baseRevision: 0,
		config: edited.config,
	})
	await modern.expectClose(4403)
	const late = await join(a.id, a.viewerToken)
	await late.next()
	const paused = await late.next()
	assert(
		paused.type === 'playback' && paused.track && paused.ageMs !== undefined
	)
	assert.equal(paused.track.updatedAt - paused.ageMs, pausedSince)
	assert.equal(paused.track.positionMs, 42000)
	late.close()
	viewer.send(update)
	await viewer.expectClose(4403)
	const old = await join(a.id, a.viewerToken)
	await old.next()
	publisher.send({ type: 'rotate' })
	const rotated = await publisher.next()
	assert(rotated.type === 'rotated')
	await old.expectClose(4401)
	await (await join(a.id, a.viewerToken)).expectClose(4401)
	const live = await join(a.id, rotated.viewerToken)
	await live.next()
	await live.next()
	const replacement = await join(a.id, a.publisherToken)
	await replacement.next()
	await publisher.expectClose(4409)
	replacement.send(update)
	assert.deepEqual(await live.next(), { type: 'playback', track: null })
	const fresh = await live.next()
	assert(fresh.type === 'playback' && fresh.track?.title === 'Test')
	replacement.close()
	assert.deepEqual(await live.next(), { type: 'playback', track: null })
	// Restart Spotify, seek, then reload OBS without changing the URL.
	const restarted = await join(a.id, a.publisherToken)
	await restarted.next()
	restarted.send({ ...update, track: { ...track, playing: true } })
	await live.next()
	restarted.send({
		...update,
		sequence: 2,
		track: { ...track, playing: true, positionMs: 45000 },
	})
	const seek = await live.next()
	assert(
		seek.type === 'playback' && seek.track && seek.track.positionMs >= 45000
	)
	live.close()
	const refreshed = await join(a.id, rotated.viewerToken)
	await refreshed.next()
	const resumed = await refreshed.next()
	assert(resumed.type === 'playback' && resumed.track?.playing)
	assert(resumed.ageMs !== undefined)
	assert.equal(resumed.track.positionMs, 45000 + resumed.ageMs)
	restarted.close()
	assert.deepEqual(await refreshed.next(), { type: 'playback', track: null })
	refreshed.close()
	const idle = await join(a.id, rotated.viewerToken)
	assert.deepEqual(await idle.next(), { type: 'ready', role: 'viewer' })
	assert.deepEqual(await idle.next(), { type: 'playback', track: null })
	idle.close()
	// Reuse the other synthetic room for dashboard checks.
	{
		const room = local ? await create() : b
		const other = local ? b : a
		const ownerSocket = await join(room.id, room.publisherToken, 2)
		const ready = await ownerSocket.next()
		assert(ready.type === 'ready' && ready.migration)
		const { appearance, ...trackData } = track
		ownerSocket.send({
			type: 'migrate',
			viewerToken: room.viewerToken,
			appearance,
		})
		assert.deepEqual(await ownerSocket.next(), { type: 'migrated' })
		const pair = { type: 'pair', viewerToken: room.viewerToken }
		const obs = await join(room.id, room.viewerToken)
		await obs.next()
		await obs.next()
		obs.send(pair)
		await obs.expectClose(4403)
		ownerSocket.send(pair)
		const issued = await ownerSocket.next()
		assert(issued.type === 'pair.granted')
		const grant = { action: 'pair', grant: issued.grant }
		let cookie = ''
		async function post(body: unknown, id = room.id, source = origin) {
			const response = await fetch(origin + '/api/editor/' + id, {
				method: 'POST',
				headers: {
					Origin: source,
					Cookie: cookie,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify(body),
			})
			assert.equal(response.headers.get('cache-control'), 'no-store')
			return response
		}
		assert.equal(
			(await post(grant, room.id, 'https://open.spotify.com')).status,
			403
		)
		assert.equal((await post(grant, other.id)).status, 401)
		const exchange = await post(grant)
		assert.equal(exchange.status, 200)
		const header = exchange.headers.get('set-cookie')
		assert(header)
		if (origin.startsWith('https://')) assert(header.includes('; Secure'))
		assert(
			header.includes('HttpOnly') &&
				header.includes('SameSite=Strict') &&
				header.includes('Path=/api/editor/' + room.id)
		)
		cookie = header.split(';')[0]
		assert.equal((await post(grant)).status, 401)
		assert.equal((await post({ action: 'ticket' }, other.id)).status, 401)
		const getTicket = async () =>
			z
				.object({ ticket: z.string() })
				.parse(await (await post({ action: 'ticket' })).json()).ticket
		// Dropped handshakes can temporarily fill the ticket window.
		const credential = await getTicket()
		if (local) {
			await Promise.all(Array.from({ length: 7 }, getTicket))
			assert.equal((await post({ action: 'ticket' })).status, 429)
		}
		await (await join(other.id, credential, 2)).expectClose(4401)
		let editor = await join(room.id, credential, 2)
		assert.deepEqual(await editor.next(), {
			type: 'ready',
			role: 'editor',
			protocol: 2,
		})
		assert.equal((await editor.next()).type, 'config.snapshot')
		assert.deepEqual(await editor.next(), {
			type: 'publisher.status',
			connected: true,
		})
		await editor.next()
		await (await join(room.id, credential, 2)).expectClose(4401)
		const monitor = await join(room.id, room.viewerToken, 2)
		assert.equal((await monitor.next()).type, 'ready')
		const imported = await monitor.next()
		assert(imported.type === 'config.snapshot' && imported.revision === 1)
		assert.deepEqual(imported.config.appearance, appearance)
		assert.deepEqual(await monitor.next(), { type: 'playback', track: null })
		for (const [i, playing] of [true, false].entries()) {
			ownerSocket.send({
				...update,
				sequence: i + 1,
				track: { ...trackData, playing },
			})
			const dashboardEvent = await editor.next()
			const obsEvent = await monitor.next()
			for (const event of [dashboardEvent, obsEvent]) {
				assert(
					event.type === 'playback' &&
						event.track?.title === track.title &&
						!('appearance' in event.track) &&
						event.track.playing === playing
				)
			}
		}
		ownerSocket.close()
		assert.deepEqual(await editor.next(), { type: 'playback', track: null })
		assert.deepEqual(await monitor.next(), { type: 'playback', track: null })
		monitor.close()
		assert.deepEqual(await editor.next(), {
			type: 'publisher.status',
			connected: false,
		})
		editor.send({
			type: 'config.update',
			baseRevision: 1,
			requestId: 'offline',
			config: { schemaVersion: 1, appearance: defaults },
		})
		assert.equal((await editor.next()).type, 'config.updated')
		assert.equal((await editor.next()).type, 'config.saved')
		async function reopenEditor() {
			const socket = await join(room.id, await getTicket(), 2)
			assert.deepEqual(await socket.next(), {
				type: 'ready',
				role: 'editor',
				protocol: 2,
			})
			const saved = await socket.next()
			assert(saved.type === 'config.snapshot' && saved.revision === 2)
			assert.deepEqual(saved.config.appearance, defaults)
			assert.deepEqual(await socket.next(), {
				type: 'publisher.status',
				connected: false,
			})
			assert.deepEqual(await socket.next(), { type: 'playback', track: null })
			return socket
		}
		if (restart) {
			editor.close()
			await waitForRestart()
			// Request a fresh ticket with the original session cookie.
			editor = await reopenEditor()
		}
		const copy = async () =>
			z
				.object({ url: z.string() })
				.parse(await (await post({ action: 'copy' })).json()).url
		assert(
			(await copy()) === origin + '/overlay/' + room.id + '#' + room.viewerToken
		)
		const oldViewer = await join(room.id, room.viewerToken)
		await oldViewer.next()
		assert.equal((await post({ action: 'reset' })).status, 400)
		assert.equal((await post({ action: 'reset', confirm: true })).status, 200)
		await oldViewer.expectClose(4401)
		assert.equal((await editor.next()).type, 'viewer.changed')
		await (await join(room.id, room.viewerToken)).expectClose(4401)
		const replacementUrl = await copy()
		const newViewer = await join(room.id, new URL(replacementUrl).hash.slice(1))

		assert.equal((await newViewer.next()).type, 'ready')
		assert.deepEqual(await newViewer.next(), { type: 'playback', track: null })
		const returning = await join(room.id, room.publisherToken, 2)
		const resumedRoom = await returning.next()
		assert(resumedRoom.type === 'ready' && resumedRoom.migration === false)
		returning.send({ type: 'playback', sequence: 1, track: trackData })
		const liveTrack = await newViewer.next()
		assert(
			liveTrack.type === 'playback' && liveTrack.track?.title === track.title
		)
		assert.deepEqual(liveTrack.track.appearance, defaults)
		assert((await copy()) === replacementUrl)
		returning.close()
		await newViewer.next()
		const restored = await reopenEditor()
		assert.equal((await post({ action: 'logout' })).status, 200)
		await editor.expectClose(4401)
		await restored.expectClose(4401)
		assert.equal((await post({ action: 'ticket' })).status, 401)

		newViewer.close()
	}

	if (local) {
		// Exercise limits only in the local emulator.
		const waiting = await Promise.all(
			Array.from({ length: 4 }, () => join(b.id))
		)
		await (await join(b.id)).expectClose(4429)
		for (const pending of waiting) await pending.expectClose(4401)
		const owner = await join(b.id, b.publisherToken)
		await owner.next()
		for (let i = 0; i < 8; i++) {
			const screen = await join(b.id, b.viewerToken)
			assert.deepEqual(await screen.next(), { type: 'ready', role: 'viewer' })
			await screen.next()
		}
		await (await join(b.id, b.viewerToken)).expectClose(4429)
		owner.send({ type: 'rotate' })
		const reset = await owner.next()
		assert(reset.type === 'rotated')
		owner.send({ type: 'rotate' })
		await owner.expectClose(4429)
		const check = await join(b.id, reset.viewerToken)
		assert.deepEqual(await check.next(), { type: 'ready', role: 'viewer' })
		const fast = await join(b.id, b.publisherToken)
		await fast.next()
		for (let i = 0; i < 21; i++) {
			fast.send({ type: 'playback', track: null, sequence: 1 })
		}
		await fast.expectClose(4429)
	}
	process.stdout.write('Room checks passed\n')
} finally {
	close()
}
