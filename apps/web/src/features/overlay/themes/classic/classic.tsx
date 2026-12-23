import { useSyncExternalStore, type CSSProperties } from 'react'
import type { Appearance } from '@boxscast/shared/appearance'
import type { Artwork } from '../../hooks/use-cover'
import type { Track } from '@boxscast/shared/protocol'
import { usePosition } from '../../hooks/use-position'
import type { MotionValue } from 'motion/react'
import { SlidingNumber } from '@/components/ui/sliding-number'
import { Vinyl } from '../../components/vinyl'
import { useVinyl } from '../../hooks/use-vinyl'
import { Marquee } from '../../components/marquee'

const preference =
	typeof window !== 'undefined'
		? window.matchMedia('(prefers-reduced-motion: reduce)')
		: undefined
function subscribeMotion(update: () => void) {
	preference?.addEventListener('change', update)
	return () => preference?.removeEventListener('change', update)
}

function Clock({
	seconds,
	playing,
	countdown = false,
}: {
	seconds: number
	playing: boolean
	countdown?: boolean
}) {
	const minutes = Math.floor(seconds / 60)
	const remainder = seconds % 60
	const direction = countdown ? 'down' : 'up'
	if (!playing) {
		return (
			<span>
				{minutes}:{String(remainder).padStart(2, '0')}
			</span>
		)
	}
	return (
		<span className="inline-flex">
			<SlidingNumber value={minutes} direction={direction} />:
			<SlidingNumber value={remainder} direction={direction} padStart />
		</span>
	)
}

function Timeline({ track, reduced }: { track: Track; reduced: boolean }) {
	const position = usePosition(track)
	const elapsed = Math.floor(position / 1000)
	const remaining = Math.ceil((track.durationMs - position) / 1000)
	return (
		<div className="timeline">
			<Clock
				key={'elapsed-' + track.id}
				seconds={elapsed}
				playing={track.playing && !reduced}
			/>
			<div className="rail">
				<div
					style={{ transform: 'scaleX(' + position / track.durationMs + ')' }}
				/>
			</div>
			<Clock
				key={'remaining-' + track.id}
				seconds={remaining}
				playing={track.playing && !reduced}
				countdown
			/>
		</div>
	)
}

export function Classic({
	track,
	appearance: settings,
	rotation,
	cover,
}: {
	track: Track
	appearance: Appearance
	rotation?: MotionValue<number>
	cover?: Artwork
}) {
	const reduced = useSyncExternalStore(
		subscribeMotion,
		() => preference?.matches ?? false,
		() => false
	)
	const { playing } = track
	const record = useVinyl(track.artworkId, playing && !!settings.vinyl, cover)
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
				reduced={reduced}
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
				{settings.progress && <Timeline track={track} reduced={reduced} />}
			</div>
		</section>
	)
}
