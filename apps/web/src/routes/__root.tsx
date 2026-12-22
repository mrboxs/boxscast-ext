import {
	ClientOnly,
	HeadContent,
	Scripts,
	createRootRoute,
} from '@tanstack/react-router'
import { lazy, Suspense } from 'react'
import icon from '../../../../brand/web/favicon.svg?no-inline'
import appCss from '../styles.css?url'

const Devtools = import.meta.env.DEV ? lazy(() => import('../devtools')) : null

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: 'utf-8' },
			{ name: 'viewport', content: 'width=device-width, initial-scale=1' },
			{ name: 'referrer', content: 'no-referrer' },
			{ title: 'Boxscast · Worker check' },
		],
		links: [
			{ rel: 'stylesheet', href: appCss },
			{ rel: 'icon', href: icon, type: 'image/svg+xml' },
		],
	}),
	notFoundComponent: () => <p>Page not found</p>,
	shellComponent: ({ children }) => (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				{Devtools && (
					<ClientOnly>
						<Suspense fallback={null}>
							<Devtools />
						</Suspense>
					</ClientOnly>
				)}
				<Scripts />
			</body>
		</html>
	),
})
