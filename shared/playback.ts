import type { Appearance } from './appearance'
import type { Track } from './protocol'

export function positionAt(track: Track, now: number) {
	const elapsed = track.playing ? Math.max(0, now - track.updatedAt) : 0
	return Math.min(track.durationMs, track.positionMs + elapsed)
}

export function shouldPublish(last: Track | null, next: Track | null) {
	if (!last || !next) return last !== next
	return (
		last.id !== next.id ||
		last.playing !== next.playing ||
		last.title !== next.title ||
		last.artist !== next.artist ||
		last.artworkId !== next.artworkId ||
		last.durationMs !== next.durationMs ||
		Math.abs(positionAt(last, next.updatedAt) - next.positionMs) >= 1500 ||
		(next.playing && next.updatedAt - last.updatedAt >= 30000)
	)
}

export function createBroadcastState() {
	let last: Track | null = null
	return (track: Track | null, force = false) => {
		if (!force && !shouldPublish(last, track)) return undefined
		last = track
		return track
	}
}

// Room receipt time is independent of publisher and viewer clocks.
export function pauseStart(
	previous: Track | null,
	next: Track | null,
	since?: number
) {
	if (!next || next.playing) return undefined
	if (previous?.id === next.id && !previous.playing) {
		return since ?? previous.updatedAt
	}
	return next.updatedAt
}

// A refreshed viewer inherits the snapshot's age without comparing device clocks.
export function displayLifetime(
	track: Track,
	ageMs: number,
	hideAfter: Appearance['hideAfter']
) {
	if (!track.playing) {
		return hideAfter === 0 ? null : hideAfter * 1000 - ageMs
	}
	return Math.min(65000 - ageMs, track.durationMs - track.positionMs + 1500)
}
