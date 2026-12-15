import { useEffect, useState } from 'react'
import { joinRoom } from '../shared/connection'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { NowPlaying } from './components/overlay/NowPlaying'
import type { Track } from '../shared/protocol'

export default function App() {
	const [track, setTrack] = useState<Track | null>(null)
	useEffect(() => {
		const id = /^\/overlay\/([a-f0-9-]{36})$/.exec(location.pathname)?.[1]
		const token = location.hash.slice(1)
		if (!id || token.length !== 72) return
		let expiry: ReturnType<typeof setTimeout>
		let pausedId: string | undefined
		const socket = joinRoom({
			origin: location.origin,
			id,
			token,
			role: 'viewer',
			message(event) {
				if (event.type !== 'playback') return
				const next = event.track
				const paused = next && !next.playing ? next.id : undefined
				// A periodic snapshot of the same paused song must not reopen the overlay.
				if (paused && paused === pausedId) return
				pausedId = paused
				clearTimeout(expiry)
				setTrack(next && { ...next, updatedAt: Date.now() })
				if (next) {
					const remaining = Math.max(0, next.durationMs - next.positionMs)
					expiry = setTimeout(
						() => setTrack(null),
						paused ? 5000 : Math.min(65000, remaining + 1500)
					)
				}
			},
			disconnected() {
				clearTimeout(expiry)
				setTrack(null)
			},
		})
		return () => {
			clearTimeout(expiry)
			socket.close()
		}
	}, [])
	if (location.pathname.startsWith('/overlay/')) {
		return (
			<MotionConfig reducedMotion="user">
				<div className="overlay">
					<AnimatePresence mode="wait">
						{track && <NowPlaying key={track.id} track={track} />}
					</AnimatePresence>
				</div>
			</MotionConfig>
		)
	}
	return (
		<main className="p-6">
			<h1 className="text-xl font-semibold">Boxscast</h1>
			<p>
				In Spotify, open your profile menu, select Boxscast and copy the OBS
				URL.
			</p>
		</main>
	)
}
