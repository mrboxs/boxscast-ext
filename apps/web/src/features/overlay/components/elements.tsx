import type { ReactNode } from 'react'
import type { IllustratedTheme } from '@boxscast/shared/appearance'
import type { Track } from '@boxscast/shared/protocol'
import { usePosition } from '../hooks/use-position'
import type { Artwork } from '../hooks/use-cover'
import { Marquee } from './marquee'

export type Layout = {
	id: string
	track: Track
	theme: IllustratedTheme
	playing: boolean
	progress: boolean
	vinyl: boolean
	artwork: boolean
	empty: boolean
	paired: boolean
	cover?: Artwork
}

export function Labels({
	layout,
	x,
	end,
	top = 19,
	artistEnd = end,
}: {
	layout: Layout
	x: number
	end: number
	top?: number
	artistEnd?: number
}) {
	const { track, progress, theme } = layout
	const y =
		top +
		(progress
			? 0
			: theme === 'Sunny Farm' || theme === 'Night Rail'
				? 3
				: theme === 'Mixtape'
					? 5
					: 10)
	return (
		<g key={track.id} className="track-labels">
			<foreignObject x={x} y={y} width={end - x} height="39">
				<div className="song-name">
					<Marquee text={track.title} />
				</div>
			</foreignObject>
			<foreignObject
				x={x + 2}
				y={y + (theme === 'Mixtape' ? 46 : theme === 'Pocket' ? 30 : 35)}
				width={artistEnd - x - 2}
				height="26"
			>
				<div className="artist-name">
					<Marquee text={track.artist} />
				</div>
			</foreignObject>
		</g>
	)
}

export function RecordDisc({
	layout,
	x,
	y,
	size,
	edge,
	tint,
	pixel = false,
}: {
	layout: Layout
	x: number
	y: number
	size: number
	edge: string
	tint: string
	pixel?: boolean
}) {
	const { artwork, vinyl, paired, theme } = layout
	if (!vinyl) return null
	const pocket = theme === 'Pocket'
	const dark = pocket ? '#243c22' : '#171523'
	const accent = pocket ? '#a6c867' : `var(--bright,${tint})`
	const shine = pocket ? '#7f994b' : '#575169'
	const line = pocket ? '#476330' : '#373348'
	const offset = paired ? size * 0.34 : 0
	return (
		<g
			className="record"
			style={{
				opacity: artwork && !paired ? 0 : 1,
				transform: `translate(${x + offset}px,${y}px) scale(${size / 80})`,
			}}
		>
			{pixel ? (
				<path
					d="M-12-39H12V-36H21V-33H27V-27H33V-21H36V-12H39V12H36V21H33V27H27V33H21V36H12V39H-12V36H-21V33H-27V27H-33V21H-36V12H-39V-12H-36V-21H-33V-27H-27V-33H-21V-36H-12Z"
					fill={dark}
					stroke={edge}
					strokeWidth="3"
				/>
			) : (
				<>
					<circle r="39.5" fill={dark} stroke="white" strokeWidth="5" />
					<circle r="38.5" fill="none" stroke={edge} strokeWidth="2" />
				</>
			)}
			{(pixel ? [22, 28, 34] : [18, 20, 22, 24, 26, 28, 30, 32, 34, 36]).map(
				(r) => (
					<circle
						key={r}
						r={r}
						fill="none"
						stroke={line}
						strokeWidth={pixel ? 2 : 1}
					/>
				)
			)}
			<g className="spin">
				{pixel ? (
					<>
						<path
							fill={shine}
							d="M-26-23h5v-5h6v-4h7v4h-6v5h-6v5h-6ZM26 19h-5v5h-6v4H8v4h7v-4h6v-5h5Z"
						/>
						<path
							d="M-6-15H6V-12H12V-6H15V6H12V12H6V15H-6V12H-12V6H-15V-6H-12V-12H-6Z"
							fill={accent}
						/>
						<path fill={dark} d="M-6-10h12v4H-6ZM-3-3h6v6h-6ZM5 6h4v3H5Z" />
					</>
				) : (
					<>
						<path
							d="M-31-19A36 36 0 0 1-10-35L-5-17Q-12-16-16-9ZM31 19A36 36 0 0 1 10 35L5 17Q12 16 16 9Z"
							fill="white"
							opacity=".19"
						/>
						<circle r="16" fill={accent} stroke="#0f1020" strokeWidth="1.6" />
						<path
							d="M-9-5Q-3-14 8-8"
							fill="none"
							stroke={dark}
							strokeWidth="2.4"
						/>
						<circle r="3" fill={dark} stroke="white" />
						<circle cy="10" r="1.8" fill={dark} />
					</>
				)}
			</g>
		</g>
	)
}

export function Jacket({
	layout,
	x,
	y,
	children,
}: {
	layout: Layout
	x: number
	y: number
	children: ReactNode
}) {
	if (!layout.artwork) return null
	return (
		<g
			className="jacket"
			style={{
				transformOrigin: `${x}px ${y}px`,
				transform: layout.paired ? 'translateX(-6px) scale(.84)' : 'none',
			}}
		>
			<g key={layout.cover?.src} className="cover-swap">
				{children}
			</g>
		</g>
	)
}

export function Meter({
	track,
	children,
}: {
	track: Track
	children: (fraction: number, elapsed: string) => ReactNode
}) {
	const position = usePosition(track)
	const elapsed = Math.floor(position / 1000)
	return (
		<g className="progress-meter">
			{children(
				position / track.durationMs,
				Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0')
			)}
		</g>
	)
}
