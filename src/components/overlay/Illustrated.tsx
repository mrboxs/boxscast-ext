import { useId, type CSSProperties } from 'react'
import {
	stickers,
	type Appearance,
	type IllustratedTheme,
} from '@boxscast/shared/appearance'
import type { Track } from '@boxscast/shared/protocol'
import { accentColors } from './accents'
import type { Artwork } from './use-cover'
import { Sticker } from './Sticker'
import { Pixel } from './Pixel'

export function Illustrated({
	track,
	theme,
	appearance,
	cover,
	playing,
}: {
	track: Track
	theme: IllustratedTheme
	appearance: Appearance
	cover?: Artwork
	playing: boolean
}) {
	const id = useId()
	const sticker = stickers.some((t) => t === theme)
	const { accent, artwork, vinyl, progress } = appearance
	const custom =
		accent === 'original'
			? undefined
			: accentColors(accent ?? cover?.colors[0] ?? '#593c90')
	const layout = {
		id,
		track,
		theme,
		playing,
		progress,
		vinyl: !!vinyl,
		artwork,
		empty: !artwork && !vinyl,
		paired: artwork && !!vinyl && playing,
		cover,
	}
	return (
		<svg
			viewBox="0 0 480 120"
			className="illustrated"
			data-theme={theme}
			data-family={sticker ? 'sticker' : 'pixel'}
			data-playing={playing}
			style={custom as CSSProperties}
			role="img"
			aria-label={`${playing ? 'Now playing' : 'Paused'}: ${track.title} · ${track.artist}`}
		>
			{sticker ? <Sticker {...layout} /> : <Pixel {...layout} />}
		</svg>
	)
}
