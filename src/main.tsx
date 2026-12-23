// V1 entry for the unbound Worker and standalone SPA until cutover.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Landing } from './Landing'
import { LazyDashboard } from '../apps/web/src/features/dashboard/lazy-dashboard'
import { OverlayPage } from './OverlayPage'
import { startPairing } from '../apps/web/src/features/dashboard/dashboard-session'

function legacyPage() {
	const { pathname } = location
	if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
		return <LazyDashboard pairing={startPairing()} />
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
