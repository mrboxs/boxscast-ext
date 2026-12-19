import { createFileRoute } from '@tanstack/react-router'
import { editRoom } from '../../server/editor'

export const Route = createFileRoute('/api/editor/$id')({
	server: {
		handlers: {
			POST: ({ request, params }) => editRoom(request, params.id),
		},
	},
})
