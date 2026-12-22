// V1 entry for the unbound Worker and standalone SPA until cutover.
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Landing } from './Landing'
import { OverlayPage } from './OverlayPage'
import { startPairing } from './dashboard-session'

function legacyPage() {
	const { pathname } = location
	if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
		const pairing = startPairing()
		const Dashboard = lazy(() => import('./Dashboard'))
		return (
			<Suspense fallback={null}>
				<Dashboard pairing={pairing} />
			</Suspense>
		)
	}
	if (pathname.startsWith('/overlay/')) {
		return <OverlayPage id={pathname.slice('/overlay/'.length)} />
	}
	return <Landing />
}

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<ThemeProvider>{legacyPage()}</ThemeProvider>
	</StrictMode>
)
