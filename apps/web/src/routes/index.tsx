import { createFileRoute, Link } from '@tanstack/react-router'
import { Landing } from '@/Landing'

export const Route = createFileRoute('/')({
	component: () => <Landing Link={Link} />,
})
