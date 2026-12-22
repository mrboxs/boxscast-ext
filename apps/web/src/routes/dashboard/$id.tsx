import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { LazyDashboard } from '@/LazyDashboard'
import { startPairing } from '@/dashboard-session'

export const Route = createFileRoute('/dashboard/$id')({
	ssr: false,
	remountDeps: ({ params }) => params.id,
	component: function RoomDashboard() {
		const { id } = Route.useParams()
		// A preload must never redeem a grant. Reuse the exchange on effect replay.
		const exchange = useRef<Promise<string | null> | null>(null)
		const [pairing, setPairing] = useState<Promise<string | null> | null>(null)
		useEffect(() => {
			exchange.current ??= startPairing(id)
			setPairing(exchange.current)
		}, [id])
		return pairing && <LazyDashboard pairing={pairing} />
	},
})
