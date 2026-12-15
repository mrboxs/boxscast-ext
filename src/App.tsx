import { useEffect, useState } from 'react'
import { joinRoom } from '../shared/connection'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { NowPlaying } from './components/overlay/NowPlaying'
import './components/overlay/overlay.css'
import { displayLifetime } from '../shared/playback'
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
				else if (paused?.id !== next.id) {
					paused = { id: next.id, since: now - (event.ageMs ?? 0) }
				}
				if (!next) {
					setTrack(null)
					return
				}
				const timeout = displayLifetime(
					next,
					paused ? now - paused.since : (event.ageMs ?? 0)
				)
				if (timeout === null) {
					setTrack(next)
					return
				}
				if (timeout <= 0) {
					setTrack(null)
					return
				}
				setTrack({ ...next, updatedAt: now })
				expiry = setTimeout(() => setTrack(null), timeout)
			},
			disconnected() {
				paused = undefined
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
				In Spotify, open Profile → Boxscast → Overlay settings. Turn on
				broadcasting and copy the OBS URL.
			</p>
			<nav className="mt-3 flex gap-4 text-sm">
				<a className="underline" href="/privacy">
					Privacy policy
				</a>
				<a className="underline" href="/licenses">
					Licenses
				</a>
			</nav>
		</main>
	)
}
