import { useEffect, useState } from 'react'
import {
	IconAspectRatio,
	IconMusic,
	IconPhoto,
	IconSun,
	IconMoon,
	IconGridDots,
	IconDeviceDesktop,
	IconPlayerPlay,
	IconPlayerPause,
} from '@tabler/icons-react'
import type { Appearance } from '@boxscast/shared/appearance'
import { positionAt } from '@boxscast/shared/playback'
import { Button } from '@/components/ui/button'
import type { Track } from '@boxscast/shared/protocol'
import { NowPlaying } from '../../overlay/components/now-playing'
import type { Artwork } from '../../overlay/hooks/use-cover'
import { Badge } from '@/components/ui/badge'
import {
	Card,
	CardHeader,
	CardTitle,
	CardAction,
	CardContent,
} from '@/components/ui/card'

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
	Tooltip,
	TooltipTrigger,
	TooltipContent,
} from '@/components/ui/tooltip'

const backgrounds = [
	{ name: 'Landscape', icon: IconPhoto },
	{ name: 'Transparency grid', icon: IconGridDots },
	{ name: 'Light', icon: IconSun },
	{ name: 'Dark', icon: IconMoon },
]

const sample: Track = {
	id: 'sample',
	title: 'Midnight Lights',
	artist: 'The Moonlit Hours',
	durationMs: 233000,
	positionMs: 87000,
	playing: false,
	updatedAt: 0,
}

function Sample({
	appearance,
	cover,
}: {
	appearance: Appearance
	cover?: Artwork
}) {
	const [song, setSong] = useState(() => ({
		...sample,
		playing: true,
		updatedAt: Date.now(),
	}))
	useEffect(() => {
		if (!song.playing) return
		const timer = setTimeout(
			() => setSong({ ...song, updatedAt: Date.now(), positionMs: 0 }),
			song.durationMs - positionAt(song, Date.now())
		)
		return () => clearTimeout(timer)
	}, [song])
	const label = song.playing ? 'Pause sample' : 'Play sample'
	return (
		<>
			<NowPlaying track={song} cover={cover} appearance={appearance} />
			<Button
				className="absolute -bottom-9 left-1/2 -translate-x-1/2"
				variant="secondary"
				size="sm"
				aria-label={label}
				onClick={() => {
					const now = Date.now()
					setSong({
						...song,
						playing: !song.playing,
						positionMs: positionAt(song, now),
						updatedAt: now,
					})
				}}
			>
				{song.playing ? (
					<IconPlayerPause data-icon="inline-start" />
				) : (
					<IconPlayerPlay data-icon="inline-start" />
				)}
				{label}
			</Button>
		</>
	)
}

function PauseStatus({ deadline }: { deadline: number }) {
	const [hidden, setHidden] = useState(() => Date.now() >= deadline)
	useEffect(() => {
		if (hidden) return
		const timer = setTimeout(
			() => setHidden(true),
			Math.max(0, deadline - Date.now())
		)
		return () => clearTimeout(timer)
	}, [deadline, hidden])
	return hidden ? 'Hidden in OBS while paused' : 'Paused in Spotify'
}

export function OverlayPreview({
	cover,
	track,
	appearance,
}: {
	cover?: Artwork
	track: Track | null
	appearance: Appearance
}) {
	const [background, setBackground] = useState('Landscape')
	const deadline =
		track && !track.playing && appearance.hideAfter
			? track.updatedAt + appearance.hideAfter * 1000
			: null
	return (
		<Card className="preview-card min-w-0 flex-1 sm:[--card-spacing:--spacing(5)]">
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<IconDeviceDesktop className="size-5 text-muted-foreground" />
					Preview
				</CardTitle>
				<CardAction>
					<Badge variant="secondary">
						<IconMusic data-icon="inline-start" />
						{track ? (track.playing ? 'Live' : 'Live · Paused') : 'Sample'}
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-3">
				<div
					data-background={background}
					className="preview-stage relative isolate grid min-h-40 flex-1 place-items-center overflow-hidden rounded-lg p-3 has-[.illustrated]:min-h-52 has-[button]:min-h-52 sm:min-h-52 sm:p-6 lg:min-h-72"
				>
					<div className="relative aspect-[4/1] w-full max-w-[480px] min-w-0 [container-type:inline-size]">
						{track ? (
							<NowPlaying cover={cover} appearance={appearance} track={track} />
						) : (
							<Sample appearance={appearance} cover={cover} />
						)}
					</div>
				</div>
				<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
					<span className="flex items-center gap-1">
						<IconAspectRatio className="size-4" />
						480 × 120 px
					</span>
					<ToggleGroup
						className="lg:order-last"
						aria-label="Preview background"
						value={[background]}
						deselectable={false}
						spacing={1}
						onValueChange={([value]) => setBackground(value)}
					>
						{backgrounds.map(({ name, icon: Icon }) => (
							<Tooltip key={name}>
								<TooltipTrigger
									render={
										<ToggleGroupItem
											value={name}
											aria-label={name}
											className="size-8 p-0"
										/>
									}
								>
									<Icon />
								</TooltipTrigger>
								<TooltipContent>{name}</TooltipContent>
							</Tooltip>
						))}
					</ToggleGroup>
					{track && !track.playing && (
						<span className="order-last w-full text-center lg:order-none lg:w-auto">
							{deadline !== null ? (
								<PauseStatus key={deadline} deadline={deadline} />
							) : (
								'Paused in Spotify'
							)}
						</span>
					)}
				</div>
			</CardContent>
		</Card>
	)
}
