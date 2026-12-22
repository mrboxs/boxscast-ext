import type { ComponentType } from 'react'
import { BrandLogo } from './components/BrandLogo'

type PageLink = {
	to: '/dashboard' | '/privacy'
	className: string
	children: string
}

function Anchor({ to, className, children }: PageLink) {
	return (
		<a href={to} className={className}>
			{children}
		</a>
	)
}

export function Landing({ Link = Anchor }: { Link?: ComponentType<PageLink> }) {
	return (
		<main className="min-h-dvh bg-background p-6">
			<h1 className="mb-3">
				<BrandLogo />
			</h1>
			<p>
				In Spotify, open Profile → Boxscast. Choose Connect, then Open Dashboard
				to copy the OBS URL.
			</p>
			<nav className="mt-3 flex gap-4 text-sm">
				<Link className="underline" to="/dashboard">
					Preview themes
				</Link>
				<Link className="underline" to="/privacy">
					Privacy policy
				</Link>
				<a className="underline" href="/licenses">
					Licenses
				</a>
			</nav>
		</main>
	)
}
