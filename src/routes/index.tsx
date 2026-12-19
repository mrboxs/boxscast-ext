import { createFileRoute, Link } from '@tanstack/react-router'
import { BrandLogo } from '@/components/BrandLogo'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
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
				<Link className="underline" to="/dashboard/{-$id}">
					Preview themes
				</Link>
				<a className="underline" href="/privacy">
					Privacy policy
				</a>
				<a className="underline" href="/licenses">
					Licenses
				</a>
			</nav>
		</main>
	)
}
