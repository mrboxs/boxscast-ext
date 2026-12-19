import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { sessionResponses } from '../../server/responses'
import { getRoom } from '../../server/room-stub'
import { allowedOrigin, digest, token } from '../../server/credentials'

export const Route = createFileRoute('/api/sessions')({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const { headers, text, json } = sessionResponses()
				if (!allowedOrigin(request)) return text('Forbidden', 403)
				const origin = request.headers.get('Origin')
				if (origin) headers.set('Access-Control-Allow-Origin', origin)
				headers.set('Vary', 'Origin')
				const { success } = await env.SESSION_LIMIT.limit({
					key: request.headers.get('CF-Connecting-IP') ?? 'local',
				})
				if (!success) return text('Try again later', 429)
				const id = crypto.randomUUID()
				const publisherToken = token()
				const viewerToken = token()
				const room = getRoom(id)
				await room.initialize(await digest(publisherToken), viewerToken)
				return json({ id, publisherToken, viewerToken }, 201)
			},
		},
	},
})
