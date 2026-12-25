import { createFileRoute } from '@tanstack/react-router'
import { useDashboardSession } from '@/features/dashboard/hooks/use-dashboard-session'
import { LazyDashboard } from '@/features/dashboard/lazy-dashboard'

export const Route = createFileRoute('/dashboard/$id')({
	ssr: false,
	remountDeps: ({ params }) => params.id,
	component: function RoomDashboard() {
		const { id } = Route.useParams()
		const pairing = useDashboardSession(id)
		return pairing && <LazyDashboard pairing={pairing} />
	},
})
