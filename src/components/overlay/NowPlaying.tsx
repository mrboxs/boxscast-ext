import { useEffect, useState, type CSSProperties } from 'react'
import type { Appearance } from '../../../shared/appearance'
import type { Track } from '../../../shared/protocol'
import { positionAt } from '../../../shared/playback'
import { Marquee } from './Marquee'
import { sampleCover } from './palette'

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

export function NowPlaying({
	track,
	appearance: settings,
}: {
	track: Track
	appearance: Appearance
}) {
	const [cover, setCover] = useState<{ id: string; color?: string }>()
	const id = track.artworkId
	const loaded = cover && cover.id === id
	return (
		<section
			className="now-playing"
			data-theme={settings.theme}
			aria-label={track.playing ? 'Now playing' : 'Paused'}
			style={
				{
					'--cover': loaded ? cover.color : undefined,
					'--custom': settings.accent ?? undefined,
				} as CSSProperties
			}
		>
			<div className="sleeve" hidden={!settings.artwork}>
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
				{settings.progress && <Timeline track={track} />}
			</div>
		</section>
	)
}
