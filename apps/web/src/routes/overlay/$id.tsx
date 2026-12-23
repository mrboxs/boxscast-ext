import {
	createFileRoute,
	trimPathRight,
	useLocation,
} from '@tanstack/react-router'
import { OverlayPage } from '#/features/overlay/overlay-page'

export const Route = createFileRoute('/overlay/$id')({
	ssr: false,
	pendingComponent: () => null,
	errorComponent: () => null,
	component: function Viewer() {
		const { params, pathname } = Route.useMatch()
		// The destination fragment can arrive while this viewer is still mounted.
		const token = useLocation({
			select: (location) =>
				trimPathRight(location.pathname) === trimPathRight(pathname)
					? location.hash
					: '',
		})
		return <OverlayPage id={params.id} token={token} />
	},
})
