import { useEffect, useState } from 'react'
import { IconAspectRatio, IconMusic } from '@tabler/icons-react'
import type { Appearance } from '../../shared/appearance'
import type { Track } from '../../shared/protocol'
import { NowPlaying } from './overlay/NowPlaying'
import { Badge } from './ui/badge'
import { Card, CardHeader, CardTitle, CardAction, CardContent } from './ui/card'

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
	const deadline =
		track && !track.playing && appearance.hideAfter
			? track.updatedAt + appearance.hideAfter * 1000
			: null
	return (
		<Card className="min-w-0">
			<CardHeader>
				<CardTitle>Preview</CardTitle>
				<CardAction>
					<Badge variant="secondary">
						<IconMusic data-icon="inline-start" />
						{track ? (track.playing ? 'Live' : 'Live · Paused') : 'Sample'}
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				<div className="relative isolate grid min-h-48 place-items-center overflow-hidden rounded-lg p-3 sm:min-h-72 sm:p-6">
					<svg
						aria-hidden="true"
						className="absolute inset-0 -z-10 size-full"
						viewBox="0 0 640 320"
						preserveAspectRatio="xMidYMid slice"
					>
						<defs>
							<linearGradient id="sky" x2="0" y2="1">
								<stop stopColor="#182347" />
								<stop offset=".54" stopColor="#8665ac" />
								<stop offset=".83" stopColor="#ffa183" />
							</linearGradient>
							<pattern
								id="stars"
								width="147"
								height="78"
								patternUnits="userSpaceOnUse"
							>
								<path
									stroke="#fffc"
									strokeLinecap="round"
									strokeWidth="1.5"
									d="M17 20h.1m60 32h.1m30-45h.1m32 32h.1"
								/>
							</pattern>
						</defs>
						<rect width="640" height="320" fill="url(#sky)" />
						<rect width="640" height="170" fill="url(#stars)" />
						<circle cx="505" cy="92" r="48" fill="#ffe6cb" />
						<path
							d="M0 156 72 190 180 133 231 198 300 216 409 183 515 213 640 122V320H0Z"
							fill="#59487d"
						/>
						<path
							d="M0 110 76 187 130 210 184 202 281 254 349 236 410 248 512 205 570 198 640 143V320H0Z"
							fill="#342e5b"
						/>
						<path
							d="M0 179 95 254 174 244 307 304 449 255 522 259 640 194V320H0Z"
							fill="#151a35"
						/>
					</svg>
					<div className="relative aspect-[4/1] w-full max-w-[480px] min-w-0 [container-type:inline-size]">
						<NowPlaying appearance={appearance} track={track ?? sample} />
					</div>
				</div>
				<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
					<span className="flex items-center gap-1">
						<IconAspectRatio className="size-4" />
						480 × 120 px
					</span>
					<span>
						{deadline !== null ? (
							<PauseStatus key={deadline} deadline={deadline} />
						) : track ? (
							'Playback from Spotify'
						) : (
							'Sample stays in this preview'
						)}
					</span>
				</div>
			</CardContent>
		</Card>
	)
}
