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
		next.updatedAt - last.updatedAt >= 30000
	)
}
