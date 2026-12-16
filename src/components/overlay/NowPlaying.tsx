import { useEffect, useState, type CSSProperties } from 'react'
import type { Appearance } from '../../../shared/appearance'
import type { Track } from '../../../shared/protocol'
import { positionAt } from '../../../shared/playback'
import type { MotionValue } from 'motion/react'
import { Vinyl } from './Vinyl'
import { useVinyl } from './use-vinyl'
import { Marquee } from './Marquee'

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
	rotation,
	sample = false,
}: {
	track: Track
	appearance: Appearance
	rotation?: MotionValue<number>
	sample?: boolean
}) {
	const playing = track.playing || sample
	const record = useVinyl(track.artworkId, playing && !!settings.vinyl)
	return (
		<section
			className="now-playing"
			data-theme={settings.theme}
			aria-label={playing ? 'Now playing' : 'Paused'}
			style={
				{
					'--cover': record.state.cover?.color,
					'--custom': settings.accent ?? undefined,
				} as CSSProperties
			}
		>
			<Vinyl
				record={record}
				rotation={rotation}
				artwork={settings.artwork}
				enabled={!!settings.vinyl}
			/>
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
					{playing ? (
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
