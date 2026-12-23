/// <reference types="node" />
import assert from 'node:assert/strict'
import { on, once } from 'node:events'
import { createInterface } from 'node:readline/promises'
import { z } from 'zod'
import { serverMessage } from '@boxscast/shared/protocol'

export const spotifyOrigin = 'https://xpui.app.spotify.com'

export async function waitForRestart() {
	const terminal = createInterface({
		input: process.stdin,
		output: process.stdout,
	})
	try {
		await terminal.question(
			'Restart or replace the local Worker with the same data, key and port. Press Enter when ready.\n'
		)
	} finally {
		terminal.close()
	}
}

// Node accepts upgrade headers, but the project's DOM constructor omits them.
const NodeWebSocket = WebSocket as new (
	url: string,
	options?: { headers: { Origin: string } }
) => WebSocket

export const session = z.object({
	id: z.uuid(),
	publisherToken: z.string().length(72),
	viewerToken: z.string().length(72),
})
export function roomClient(origin: string, socketOrigin?: string) {
	async function create() {
		const response = await fetch(origin + '/api/sessions', {
			method: 'POST',
			headers: { Origin: spotifyOrigin },
		})
		assert.equal(response.status, 201)
		assert.equal(response.headers.get('cache-control'), 'no-store')
		assert.match(response.headers.get('vary') ?? '', /\borigin\b/i)
		assert.equal(
			response.headers.get('access-control-allow-origin'),
			spotifyOrigin
		)
		return session.parse(await response.json())
	}

	const clients = new Set<WebSocket>()
	async function join(id: string, token?: string, protocol?: 2) {
		// The continuity test can pause between connections while the Worker changes.
		const signal = AbortSignal.timeout(90000)
		const socket = new NodeWebSocket(
			origin.replace(/^http/, 'ws') + '/rooms/' + id,
			socketOrigin ? { headers: { Origin: socketOrigin } } : undefined
		)
		clients.add(socket)
		const events = on(socket, 'message', { signal })
		const closed = once(socket, 'close', { signal }).then(([event]) => {
			assert(event instanceof CloseEvent)
			return event.code
		})
		const unexpectedClose = closed.then((code) => {
			throw new Error('Room WebSocket closed with code ' + code)
		})
		await Promise.race([once(socket, 'open', { signal }), unexpectedClose])
		function send(data: unknown) {
			socket.send(JSON.stringify(data))
		}
		if (token) send({ type: 'auth', token, protocol })
		return {
			send,
			sendText: (text: string) => socket.send(text),
			close: () => socket.close(),
			async expectClose(code: number) {
				assert.equal(await closed, code)
			},
			async next() {
				const { value } = await Promise.race([events.next(), unexpectedClose])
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
