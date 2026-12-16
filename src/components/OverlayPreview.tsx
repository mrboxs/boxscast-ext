import { useEffect, useState } from 'react'
import {
	IconAspectRatio,
	IconMusic,
	IconPhoto,
	IconSun,
	IconMoon,
	IconGridDots,
	IconDeviceDesktop,
} from '@tabler/icons-react'
import type { Appearance } from '../../shared/appearance'
import type { Track } from '../../shared/protocol'
import { NowPlaying } from './overlay/NowPlaying'
import { Badge } from './ui/badge'
import { Card, CardHeader, CardTitle, CardAction, CardContent } from './ui/card'

import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'
import { Tooltip, TooltipTrigger, TooltipContent } from './ui/tooltip'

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
	track,
	appearance,
}: {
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
					className="preview-stage relative isolate grid min-h-40 flex-1 place-items-center overflow-hidden rounded-lg p-3 sm:min-h-52 sm:p-6 lg:min-h-72"
				>
					<div className="relative aspect-[4/1] w-full max-w-[480px] min-w-0 [container-type:inline-size]">
						<NowPlaying
							appearance={appearance}
							track={track ?? sample}
							sample={!track}
						/>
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
