import { useSyncExternalStore } from 'react'
import { OverlayPage } from '../apps/web/src/features/overlay/overlay-page'

function subscribeHash(update: () => void) {
	window.addEventListener('hashchange', update)
	return () => window.removeEventListener('hashchange', update)
}

export function LegacyViewer() {
	const token = useSyncExternalStore(subscribeHash, () =>
		location.hash.slice(1)
	)
	return (
		<OverlayPage
			id={location.pathname.slice('/overlay/'.length)}
			token={token}
		/>
	)
}
