import { createFileRoute, useLocation } from '@tanstack/react-router'
import { OverlayPage } from '#/features/overlay/overlay-page'

export const Route = createFileRoute('/overlay/$id')({
	ssr: false,
	pendingComponent: () => null,
	errorComponent: () => null,
	component: function Viewer() {
		const { id } = Route.useParams()
		const token = useLocation({ select: (location) => location.hash })
		return <OverlayPage id={id} token={token} />
	},
})
