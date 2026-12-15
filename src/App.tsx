import { useEffect, useState } from 'react'
import { joinRoom } from '../shared/connection'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { NowPlaying } from './components/overlay/NowPlaying'
import './components/overlay/overlay.css'
import { defaults } from '../shared/appearance'
import type { Track } from '../shared/protocol'

export default function App() {
	const [track, setTrack] = useState<Track | null>(null)
	useEffect(() => {
		const id = /^\/overlay\/([a-f0-9-]{36})$/.exec(location.pathname)?.[1]
		const token = location.hash.slice(1)
		if (!id || token.length !== 72) return
		let expiry: ReturnType<typeof setTimeout>
		let paused: { id: string; since: number } | undefined
		const socket = joinRoom({
			origin: location.origin,
			id,
			token,
			role: 'viewer',
			message(event) {
				if (event.type !== 'playback') return
				const next = event.track
				const now = Date.now()
				clearTimeout(expiry)
				if (!next || next.playing) paused = undefined
				else if (paused?.id !== next.id) paused = { id: next.id, since: now }
				if (!next) {
					setTrack(null)
					return
				}
				const delay = (next.appearance ?? defaults).hideAfter
				if (paused && !delay) {
					setTrack(next)
					return
				}
				const timeout = paused
					? paused.since + delay * 1000 - now
					: next.durationMs - next.positionMs + 1500
				if (timeout <= 0) {
					setTrack(null)
					return
				}
				setTrack({ ...next, updatedAt: now })
				expiry = setTimeout(() => setTrack(null), Math.min(65000, timeout))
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
						{track && (
							<motion.div
								className="overlay-transition"
								key={track.id}
								initial={{ opacity: 0, y: 8 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -6 }}
								transition={{ duration: 0.24, ease: 'easeOut' }}
							>
								<NowPlaying track={track} />
							</motion.div>
						)}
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
