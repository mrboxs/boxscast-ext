import {
	ClientOnly,
	HeadContent,
	ScriptOnce,
	Scripts,
	createRootRoute,
	useLocation,
} from '@tanstack/react-router'
import { lazy, Suspense } from 'react'
import { ThemeProvider } from '@/components/theme-provider'
import { PageMessage } from '../PageMessage'
import appCss from '../styles.css?url'

const Devtools = import.meta.env.DEV ? lazy(() => import('../devtools')) : null

// Apply the saved palette before paint. The provider takes over on hydration.
const initialTheme = `(() => {
	let theme
	try { theme = localStorage.getItem('theme') } catch {}
	if (theme !== 'light' && theme !== 'dark') {
		theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
	}
	document.documentElement.classList.add(theme)
})()`

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: 'utf-8' },
			{ name: 'viewport', content: 'width=device-width, initial-scale=1.0' },
			{ name: 'referrer', content: 'no-referrer' },
			{ title: 'Boxscast · Now Playing' },
		],
		links: [
			{ rel: 'stylesheet', href: appCss },
			{ rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
			{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
			{ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
			{ rel: 'manifest', href: '/site.webmanifest' },
		],
	}),
	notFoundComponent: () => <PageMessage title="Page not found" />,
	errorComponent: () => <PageMessage title="Could not load this page" />,
	shellComponent: function Document({ children }) {
		const path = useLocation({ select: (location) => location.pathname })
		const showDevtools =
			path === '/' || path === '/privacy' || path === '/dashboard'
		return (
			<html lang="en" suppressHydrationWarning>
				<head>
					<HeadContent />
					<ScriptOnce>{initialTheme}</ScriptOnce>
				</head>
				<body>
					<ThemeProvider>{children}</ThemeProvider>
					{Devtools && showDevtools && (
						<ClientOnly>
							<Suspense fallback={null}>
								<Devtools />
							</Suspense>
						</ClientOnly>
					)}
					<Scripts />
				</body>
			</html>
		)
	},
})
