import { defaults } from './appearance'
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

// Keep the pause clock across reconnects and preference edits. Once hidden,
// publish a single clear so late viewers also receive an empty snapshot.
export function createBroadcastState() {
	let paused: { id: string; since: number } | undefined
	let last: Track | null = null
	return (track: Track | null, hideAfter: number, force = false) => {
		if (!track || track.playing) paused = undefined
		else {
			if (paused?.id !== track.id) {
				paused = { id: track.id, since: track.updatedAt }
			}
			if (hideAfter > 0 && track.updatedAt - paused.since >= hideAfter * 1000) {
				track = null
			}
		}
		if (!force && !shouldPublish(last, track)) return undefined
		last = track
		return track
	}
}

// A refreshed viewer inherits the snapshot's age without comparing device clocks.
export function displayLifetime(track: Track, ageMs: number) {
	if (!track.playing) {
		const delay = (track.appearance ?? defaults).hideAfter
		return delay === 0 ? null : delay * 1000 - ageMs
	}
	return Math.min(65000 - ageMs, track.durationMs - track.positionMs + 1500)
}
