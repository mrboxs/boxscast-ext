/// <reference types="node" />
import assert from 'node:assert/strict'
import { on, once } from 'node:events'
import { z } from 'zod'
import { serverMessage } from '../shared/protocol'

export function roomClient(origin: string) {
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
		assert.equal(response.headers.get('cache-control'), 'no-store')
		assert.match(response.headers.get('vary') ?? '', /\borigin\b/i)
		assert.equal(
			response.headers.get('access-control-allow-origin'),
			'https://xpui.app.spotify.com'
		)
		return session.parse(await response.json())
	}

	const clients = new Set<WebSocket>()
	async function join(id: string, token?: string, protocol?: 2) {
		// The continuity test can pause between connections while the Worker changes.
		const signal = AbortSignal.timeout(90000)
		const socket = new WebSocket(origin.replace(/^http/, 'ws') + '/rooms/' + id)
		clients.add(socket)
		const events = on(socket, 'message', { signal })
		const closed = once(socket, 'close', { signal })
		await once(socket, 'open', { signal })
		function send(data: unknown) {
			socket.send(JSON.stringify(data))
		}
		if (token) send({ type: 'auth', token, protocol })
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
	return {
		create,
		join,
		close: () => {
			for (const socket of clients) socket.close()
			clients.clear()
		},
	}
}
