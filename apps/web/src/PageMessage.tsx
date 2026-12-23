import { Link, useLocation } from '@tanstack/react-router'

export function PageMessage({ title }: { title: string }) {
	const path = useLocation({ select: (location) => location.pathname })
	if (path === '/overlay' || path.startsWith('/overlay/')) return null
	return (
		<main className="min-h-dvh bg-background p-6">
			<h1 className="mb-3 text-xl font-semibold">{title}</h1>
			<Link className="underline" to="/">
				Back to Boxscast
			</Link>
		</main>
	)
}
