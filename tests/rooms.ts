/// <reference types="node" />
// Run against a live Void server with vpx tests/rooms.ts [origin].
import assert from 'node:assert/strict'
import { on, once } from 'node:events'
import { z } from 'zod'
import { defaults } from '../shared/appearance'
import { serverMessage } from '../shared/protocol'

const origin = process.argv.at(2) ?? 'http://127.0.0.1:5173'
const session = z.object({
	id: z.uuid(),
	publisherToken: z.string().length(72),
	viewerToken: z.string().length(72),
})
async function create() {
	const response = await fetch(origin + '/api/sessions', {
		method: 'POST',
		headers: { Origin: 'https://xpui.app.spotify.com' },
	})
	assert.equal(response.status, 201)
	assert.equal(
		response.headers.get('access-control-allow-origin'),
		'https://xpui.app.spotify.com'
	)
	return session.parse(await response.json())
}

const clients = new Set<WebSocket>()
const signal = AbortSignal.timeout(25000)
async function join(id: string, token?: string) {
	const socket = new WebSocket(origin.replace(/^http/, 'ws') + '/rooms/' + id)
	clients.add(socket)
	const events = on(socket, 'message', { signal })
	const closed = once(socket, 'close', { signal })
	await once(socket, 'open', { signal })
	function send(data: unknown) {
		socket.send(JSON.stringify(data))
	}
	if (token) send({ type: 'auth', token })
	return {
		send,
		close: () => socket.close(),
		async expectClose(code: number) {
			const event: unknown = (await closed)[0]
			assert(event instanceof CloseEvent)
			assert.equal(event.code, code)
		},
		async next() {
			const { value } = await events.next()
			const [event] = value as Array<MessageEvent<string>>
			return serverMessage.parse(JSON.parse(event.data))
		},
	}
}

try {
	const a = await create()
	const b = await create()
	assert.notEqual(a.id, b.id)
	const publisher = await join(a.id, a.publisherToken)
	assert.deepEqual(await publisher.next(), { type: 'ready', role: 'publisher' })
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
	publisher.send({ ...update, track: null })
	publisher.send({
		...update,
		sequence: 2,
		track: { ...track, title: 'Next', appearance: defaults },
	})
	const next = await viewer.next()
	assert(next.type === 'playback' && next.track?.title === 'Next')
	assert.deepEqual(next.track.appearance, defaults)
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
	const fresh = await live.next()
	assert(fresh.type === 'playback' && fresh.track?.title === 'Test')
	replacement.close()
	assert.deepEqual(await live.next(), { type: 'playback', track: null })
	process.stdout.write('Room checks passed\n')
} finally {
	for (const socket of clients) socket.close()
}
