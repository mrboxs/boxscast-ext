import { createFileRoute } from '@tanstack/react-router'
import Dashboard from '@/Dashboard'
import { startPairing } from '@/dashboard-session'

export const Route = createFileRoute('/dashboard/{-$id}')({
	ssr: false,
	beforeLoad: ({ params }) => ({ pairing: startPairing(params.id) }),
	component: DashboardPage,
})

function DashboardPage() {
	const { pairing } = Route.useRouteContext()
	return <Dashboard pairing={pairing} />
}
