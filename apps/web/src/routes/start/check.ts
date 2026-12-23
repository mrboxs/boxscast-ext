import { createFileRoute } from '@tanstack/react-router'

// Stream the probe back so the integration check can detect buffering.
export const Route = createFileRoute('/start/check')({
	server: {
		handlers: {
			POST: ({ request }) =>
				new Response(request.body, {
					status: 202,
					headers: {
						'Cache-Control': 'no-store',
						'Content-Type': 'text/plain; charset=utf-8',
						'X-Content-Type-Options': 'nosniff',
						'X-Request-URL': request.url,
					},
				}),
		},
	},
})
