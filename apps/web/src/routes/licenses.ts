import { createFileRoute } from '@tanstack/react-router'
import { licenses } from '@/licenses'

export const Route = createFileRoute('/licenses')({
	server: {
		handlers: {
			GET: ({ request }) =>
				new Response(licenses(request.url), {
					headers: { 'Content-Type': 'text/plain; charset=utf-8' },
				}),
		},
	},
})
