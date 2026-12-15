import { useEffect, useState } from 'react'
import { joinRoom } from '../shared/connection'
import { positionAt } from '../shared/playback'
import type { Track } from '../shared/protocol'

function clock(ms: number) {
	const seconds = Math.floor(ms / 1000)
	return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function NowPlaying({ track }: { track: Track }) {
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		if (!track.playing) return
		const timer = setInterval(() => setNow(Date.now()), 250)
		return () => clearInterval(timer)
	}, [track.playing])
	const position = positionAt(track, now)

	return (
		<section className="flex w-full max-w-[480px] gap-4 rounded-[22px] bg-[#111416]/95 p-5 text-white">
			<div className="flex size-16 shrink-0 items-center justify-center gap-1 rounded-2xl bg-[#c1fa77] text-[#111416]">
				{track.playing ? (
					<svg width="36" height="36" viewBox="0 0 36 36" aria-label="Playing">
						<path
							d="M4 15v6m7-12v18m7-24v30m7-22v14m7-10v6"
							fill="none"
							stroke="currentColor"
							strokeWidth="4"
							strokeLinecap="round"
						/>
					</svg>
				) : (
					<span className="h-6 w-5 border-x-[7px]" aria-label="Paused" />
				)}
			</div>
			<div className="min-w-0 flex-1">
				<h1 className="truncate text-xl font-semibold tracking-tight">
					{track.title}
				</h1>
				<p className="truncate text-sm text-zinc-300">{track.artist}</p>
				<div className="mt-2 flex items-center gap-2 text-xs text-zinc-300 tabular-nums">
					<span>{clock(position)}</span>
					<div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
						<div
							className="h-full rounded-full bg-[#c1fa77]"
							style={{ width: (100 * position) / track.durationMs + '%' }}
						/>
					</div>
					<span>{clock(track.durationMs)}</span>
				</div>
			</div>
		</section>
	)
}

export default function App() {
	const [track, setTrack] = useState<Track | null>(null)
	useEffect(() => {
		const id = /^\/overlay\/([a-f0-9-]{36})$/.exec(location.pathname)?.[1]
		const token = location.hash.slice(1)
		if (!id || token.length !== 72) return
		let expiry: ReturnType<typeof setTimeout>
		const socket = joinRoom({
			origin: location.origin,
			id,
			token,
			role: 'viewer',
			message(event) {
				if (event.type !== 'playback') return
				clearTimeout(expiry)
				setTrack(event.track && { ...event.track, updatedAt: Date.now() })
				if (event.track) expiry = setTimeout(() => setTrack(null), 65000)
			},
			disconnected() {
				setTrack(null)
			},
		})
		return () => {
			clearTimeout(expiry)
			socket.close()
		}
	}, [])
	if (track) return <NowPlaying track={track} />
	if (location.pathname.startsWith('/overlay/')) return null
	return (
		<main className="p-6">
			<h1 className="text-xl font-semibold">Boxscast</h1>
			<p>
				In Spotify, open your profile menu, select Boxscast and copy the OBS
				URL.
			</p>
		</main>
	)
}
