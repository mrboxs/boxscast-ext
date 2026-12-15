import { useEffect, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import type { Track } from '../../../shared/protocol'
import { positionAt } from '../../../shared/playback'
import { Marquee } from './Marquee'
import { sampleCover } from './palette'
import './overlay.css'

function clock(ms: number) {
	const seconds = Math.floor(ms / 1000)
	return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function Timeline({ track }: { track: Track }) {
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		if (!track.playing) return
		const timer = setInterval(() => setNow(Date.now()), 250)
		return () => clearInterval(timer)
	}, [track.playing])
	const position = positionAt(track, now)
	return (
		<div className="timeline">
			<span>{clock(position)}</span>
			<div className="rail">
				<div
					style={{ transform: 'scaleX(' + position / track.durationMs + ')' }}
				/>
			</div>
			<span>{clock(track.durationMs)}</span>
		</div>
	)
}

export function NowPlaying({ track }: { track: Track }) {
	const [cover, setCover] = useState<{ id: string; color?: string }>()
	const id = track.artworkId
	const loaded = cover && cover.id === id
	return (
		<motion.section
			className="now-playing"
			aria-label={track.playing ? 'Now playing' : 'Paused'}
			style={{ '--cover': loaded ? cover.color : undefined } as CSSProperties}
			initial={{ opacity: 0, y: 8 }}
			animate={{ opacity: 1, y: 0 }}
			exit={{ opacity: 0, y: -6 }}
			transition={{ duration: 0.24, ease: 'easeOut' }}
		>
			<div className="sleeve">
				{!loaded && (
					<svg
						aria-hidden="true"
						width="46"
						height="46"
						viewBox="0 0 48 48"
						fill="none"
						stroke="currentColor"
						strokeWidth="3"
					>
						<circle cx="24" cy="24" r="20" />
						<circle cx="24" cy="24" r="6" />
						<path
							d="M10 24a14 14 0 0 1 14-14m14 14a14 14 0 0 1-14 14"
							strokeLinecap="round"
						/>
					</svg>
				)}
				{id && (
					<img
						key={id}
						src={'https://i.scdn.co/image/' + id}
						alt=""
						crossOrigin="anonymous"
						referrerPolicy="no-referrer"
						onLoad={(event) =>
							setCover({ id, color: sampleCover(event.currentTarget) })
						}
						className={loaded ? 'visible-cover' : ''}
					/>
				)}
			</div>
			<div className="metadata">
				<div className="identity">
					<div className="min-w-0">
						<h1>
							<Marquee text={track.title} />
						</h1>
						<p>
							<Marquee text={track.artist} />
						</p>
					</div>
					{track.playing ? (
						<div aria-hidden="true" className="levels">
							<span />
							<span />
							<span />
							<span />
							<span />
						</div>
					) : (
						<div aria-hidden="true" className="pause" />
					)}
				</div>
				<Timeline track={track} />
			</div>
		</motion.section>
	)
}
