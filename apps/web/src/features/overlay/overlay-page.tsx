import { useEffect, useState } from 'react'
import { joinRoom } from '@boxscast/shared/connection'
import {
	AnimatePresence,
	MotionConfig,
	motion,
	useMotionValue,
} from 'motion/react'
import { NowPlaying } from './components/now-playing'
import { useCover } from './hooks/use-cover'
import './styles/overlay.css'
import { createOverlayState } from './lib/overlay-state'
import { defaults, pixels, stickers } from '@boxscast/shared/appearance'
import type { Track } from '@boxscast/shared/protocol'

type Source = { id: string; token: string }

export function OverlayPage({ id, token }: Source) {
	// A new source starts blank, without playing the previous source's exit animation.
	const valid = /^[a-f0-9-]{36}$/.test(id) && token.length === 72
	return (
		<div className="overlay">
			{valid && <Viewer key={id + token} id={id} token={token} />}
		</div>
	)
}

function Viewer({ id, token }: Source) {
	const rotation = useMotionValue(0)
	const [appearance, setAppearance] = useState(defaults)
	const [track, setTrack] = useState<Track | null>(null)
	const cover = useCover(track?.artworkId)
	useEffect(() => {
		const overlay = createOverlayState(setTrack, setAppearance)
		// StrictMode replays the mount effect before this task can open a socket.
		let socket: ReturnType<typeof joinRoom> | undefined
		const start = setTimeout(() => {
			socket = joinRoom({
				origin: location.origin,
				id,
				token,
				role: 'viewer',
				message: overlay.message,
				disconnected: overlay.reset,
			})
		}, 0)
		return () => {
			clearTimeout(start)
			overlay.dispose()
			socket?.close()
		}
	}, [id, token])
	const sticker = stickers.some((name) => name === appearance.theme)
	const pixel = pixels.some((name) => name === appearance.theme)
	return (
		<MotionConfig reducedMotion="user">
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
		</MotionConfig>
	)
}
