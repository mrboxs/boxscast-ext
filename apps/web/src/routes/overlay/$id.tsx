import { createFileRoute } from '@tanstack/react-router'
import { OverlayPage } from '@/OverlayPage'

export const Route = createFileRoute('/overlay/$id')({
	ssr: false,
	pendingComponent: () => null,
	errorComponent: () => null,
	component: function Viewer() {
		const { id } = Route.useParams()
		return <OverlayPage key={id} id={id} />
	},
})
