import { lazy, Suspense, type ComponentProps } from 'react'

// A failed editor import must not reload the page during pairing.
const Dashboard = lazy(() => import('./dashboard-page'))

export function LazyDashboard(props: ComponentProps<typeof Dashboard>) {
	return (
		<Suspense fallback={null}>
			<Dashboard {...props} />
		</Suspense>
	)
}
