import { createFileRoute } from '@tanstack/react-router'
import Dashboard from '@/Dashboard'

const sample = Promise.resolve(null)

export const Route = createFileRoute('/dashboard/')({
	ssr: false,
	component: () => <Dashboard pairing={sample} />,
})
