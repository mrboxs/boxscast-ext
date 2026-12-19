import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ThemeProvider } from '@/components/theme-provider'
import styles from '@/index.css?url'

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: 'utf-8' },
			{ name: 'referrer', content: 'no-referrer' },
			{ name: 'viewport', content: 'width=device-width, initial-scale=1.0' },
			{ title: 'Boxscast · Now Playing' },
		],
		links: [
			{ rel: 'stylesheet', href: styles },
			{ rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
			{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
			{ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
			{ rel: 'manifest', href: '/site.webmanifest' },
		],
	}),
	shellComponent: Document,
	notFoundComponent: () => <main className="p-6">Page not found</main>,
})

function Document({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body>
				<ThemeProvider>{children}</ThemeProvider>
				<Scripts />
			</body>
		</html>
	)
}
