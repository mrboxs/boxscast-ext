import { defaults, type Appearance } from '@boxscast/shared/appearance'
import { displayLifetime } from '@boxscast/shared/playback'
import type { ServerMessage, Track } from '@boxscast/shared/protocol'

// Keep hidden pauses until the room clears them. A delay change can reveal the
// same paused track, while a theme change must never refresh playing progress.
export function createOverlayState(
	show: (track: Track | null) => void,
	apply: (appearance: Appearance) => void
) {
	let track: Track | null = null
	let settings = defaults
	let protocol: 2 | undefined
	let revision = -1
	let pausedSince = 0
	let expiry: ReturnType<typeof setTimeout> | undefined

	function display(ageMs: number) {
		clearTimeout(expiry)
		if (!track) return show(null)
		const lifetime = displayLifetime(track, ageMs, settings.hideAfter)
		if (lifetime !== null && lifetime <= 0) return show(null)
		show(track)
		if (lifetime !== null) expiry = setTimeout(() => show(null), lifetime)
	}

	function reset() {
		clearTimeout(expiry)
		track = null
		revision = -1
		show(null)
	}

	function message(event: ServerMessage) {
		if (event.type === 'ready') {
			protocol = event.protocol
			return
		}
		if (event.type === 'config.snapshot' || event.type === 'config.updated') {
			if (event.revision < revision) return
			revision = event.revision
			const previous = settings
			settings = event.config.appearance
			apply(settings)
			if (
				track &&
				!track.playing &&
				previous.hideAfter !== settings.hideAfter
			) {
				display(Date.now() - pausedSince)
			}
			return
		}
		if (event.type !== 'playback') return
		if (!event.track) {
			track = null
			return display(0)
		}
		const { appearance, ...metadata } = event.track
		if (!protocol) {
			settings = appearance ?? defaults
			apply(settings)
		}
		const now = Date.now()
		if (!metadata.playing) {
			if (event.pausedForMs !== undefined) pausedSince = now - event.pausedForMs
			else if (!track || track.playing || track.id !== metadata.id) {
				pausedSince = now - (event.ageMs ?? 0)
			}
		}
		track = { ...metadata, updatedAt: now }
		display(track.playing ? (event.ageMs ?? 0) : now - pausedSince)
	}

	return { message, reset, dispose: () => clearTimeout(expiry) }
}
