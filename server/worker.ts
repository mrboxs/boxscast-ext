import start from '@tanstack/react-start/server-entry'
import { z } from 'zod'
import { allowedOrigin } from './credentials'
import { getRoom } from './room-stub'

export { RoomsIdWs } from './room-object'

export default {
	async fetch(request, env) {
		const match = /^\/rooms\/([^/]+)$/.exec(new URL(request.url).pathname)
		if (!match) return start.fetch(request)

		if (
			request.method !== 'GET' ||
			request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
		) {
			return new Response('Upgrade Required', { status: 426 })
		}
		const id = match[1]
		if (!allowedOrigin(request) || !z.uuid().safeParse(id).success) {
			return new Response(null, { status: 403 })
		}
		const { success } = await env.SOCKET_LIMIT.limit({
			key: request.headers.get('CF-Connecting-IP') ?? 'local',
		})
		if (!success) return new Response(null, { status: 429 })
		return getRoom(id).fetch(request)
	},
} satisfies ExportedHandler<Cloudflare.Env>
