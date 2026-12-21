import { lazy, Suspense, useEffect, useState } from 'react'
import { joinRoom } from '@boxscast/shared/connection'
import {
	AnimatePresence,
	MotionConfig,
	motion,
	useMotionValue,
} from 'motion/react'
import { BrandLogo } from './components/BrandLogo'
import { NowPlaying } from './components/overlay/NowPlaying'
import { useCover } from './components/overlay/use-cover'
import './components/overlay/overlay.css'
import { createOverlayState } from './overlay-state'
import { defaults, pixels, stickers } from '@boxscast/shared/appearance'
import type { Track } from '@boxscast/shared/protocol'
import { startPairing } from './dashboard-session'

const Dashboard = lazy(() => import('./Dashboard'))
const pairing =
	location.pathname === '/dashboard' ||
	location.pathname.startsWith('/dashboard/')
		? startPairing()
		: null

export default function App() {
	if (!pairing) return <OverlayPage />
	return (
		<Suspense fallback={null}>
			<Dashboard pairing={pairing} />
		</Suspense>
	)
}

function OverlayPage() {
	const rotation = useMotionValue(0)
	const [appearance, setAppearance] = useState(defaults)
	const [track, setTrack] = useState<Track | null>(null)
	const cover = useCover(track?.artworkId)
	useEffect(() => {
		const id = /^\/overlay\/([a-f0-9-]{36})$/.exec(location.pathname)?.[1]
		const token = location.hash.slice(1)
		if (!id || token.length !== 72) return
		const overlay = createOverlayState(setTrack, setAppearance)
		const socket = joinRoom({
			origin: location.origin,
			id,
			token,
			role: 'viewer',
			message: overlay.message,
			disconnected: overlay.reset,
		})
		return () => {
			overlay.dispose()
			socket.close()
		}
	}, [])
	if (location.pathname.startsWith('/overlay/')) {
		const sticker = stickers.some((name) => name === appearance.theme)
		const pixel = pixels.some((name) => name === appearance.theme)
		return (
			<MotionConfig reducedMotion="user">
				<div className="overlay">
					<AnimatePresence mode="wait">
						{track && (
							<motion.div
								className="overlay-transition"
								key="now-playing"
								initial={{ opacity: 0, y: 8 }}
								animate={{ opacity: 1, y: 0 }}
								exit={
									sticker
										? { opacity: 0, scale: 0.78, rotate: -3 }
										: pixel
											? { opacity: 0, scaleY: 0 }
											: { opacity: 0, y: -6 }
								}
								transition={{ duration: 0.24, ease: 'easeOut' }}
							>
								<NowPlaying
									cover={cover}
									track={track}
									appearance={appearance}
									rotation={rotation}
								/>
							</motion.div>
						)}
					</AnimatePresence>
				</div>
			</MotionConfig>
		)
	}
	return (
		<main className="min-h-dvh bg-background p-6">
			<h1 className="mb-3">
				<BrandLogo />
			</h1>
			<p>
				In Spotify, open Profile → Boxscast. Choose Connect, then Open Dashboard
				to copy the OBS URL.
			</p>
			<nav className="mt-3 flex gap-4 text-sm">
				<a className="underline" href="/dashboard">
					Preview themes
				</a>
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
