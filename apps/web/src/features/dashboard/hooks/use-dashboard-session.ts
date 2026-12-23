import { useEffect, useRef, useState } from 'react'
import { startPairing, type Pairing } from '../dashboard-session'

export function useDashboardSession(id: string) {
	// The route remounts per room. Preloading never runs this effect, and
	// StrictMode reuses the exchange even after the grant leaves the URL.
	const exchange = useRef<Pairing | null>(null)
	const [pairing, setPairing] = useState<Pairing | null>(null)
	useEffect(() => {
		exchange.current ??= startPairing(id)
		setPairing(exchange.current)
	}, [id])
	return pairing
}
