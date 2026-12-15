import { defaults } from '../shared/appearance'
import { expect, it } from 'vite-plus/test'
import {
	createBroadcastState,
	displayLifetime,
	pauseStart,
	positionAt,
	shouldPublish,
} from '../shared/playback'
import { playback } from '../shared/protocol'

const track = {
	id: 'spotify:track:1',
	title: 'Example',
	artist: 'Artist',
	playing: true,
	positionMs: 10000,
	durationMs: 120000,
	updatedAt: 1000,
}

it('advances locally, stops when paused and clamps to the track duration', () => {
	expect(positionAt(track, 6000)).toBe(15000)
	expect(positionAt({ ...track, playing: false }, 6000)).toBe(10000)
	expect(positionAt(track, 200000)).toBe(120000)
})

it('skips normal progress and resyncs after 30 seconds', () => {
	expect(
		shouldPublish(track, { ...track, positionMs: 11000, updatedAt: 2000 })
	).toBe(false)
	expect(
		shouldPublish(track, { ...track, positionMs: 40000, updatedAt: 31000 })
	).toBe(true)
})

it('publishes seek, pause, change and clear events', () => {
	expect(shouldPublish(track, { ...track, positionMs: 5000 })).toBe(true)
	expect(shouldPublish(track, { ...track, playing: false })).toBe(true)
	expect(shouldPublish(track, { ...track, id: 'spotify:track:2' })).toBe(true)
	expect(shouldPublish(track, null)).toBe(true)
	expect(shouldPublish(null, null)).toBe(false)
})

it('rejects invalid durations and removes unrelated metadata', () => {
	expect(
		playback.safeParse({ type: 'playback', track: { ...track, durationMs: 0 } })
			.success
	).toBe(false)
	expect(
		playback.parse({
			type: 'playback',
			track: { ...track, appearance: defaults, extra: true },
		}).track
	).toEqual(track)
})

it('publishes artwork arriving after the initial track snapshot', () => {
	expect(shouldPublish(track, { ...track, artworkId: 'a'.repeat(40) })).toBe(
		true
	)
	expect(playback.safeParse({ type: 'playback', track }).success).toBe(true)
})

it('keeps paused metadata available after the display hides it', () => {
	const sync = createBroadcastState()
	const paused = { ...track, playing: false }
	expect(sync(track)).toEqual(track)
	expect(sync(paused)).toEqual(paused)
	const later = { ...paused, updatedAt: 90000 }
	expect(sync(later)).toBeUndefined()
	expect(sync(later, true)).toEqual(later)
	expect(sync(track)).toEqual(track)
})

it('stays silent during idle and indefinite pauses while retaining changes', () => {
	const sync = createBroadcastState()
	const paused = { ...track, playing: false }
	expect(sync(null)).toBeUndefined()
	expect(sync(paused)).toEqual(paused)
	for (let second = 1; second <= 86400; second++) {
		if (sync({ ...paused, updatedAt: 1000 + second * 1000 }) !== undefined) {
			throw new Error('Unexpected paused sync')
		}
	}
	expect(sync({ ...paused, positionMs: 40000 })).toMatchObject({
		positionMs: 40000,
	})
	expect(sync(null)).toBeNull()
	expect(sync(null)).toBeUndefined()
})

it('expires stale playback and caps the lifetime at the projected end', () => {
	expect(displayLifetime(track, 64000, 5)).toBe(1000)
	expect(displayLifetime(track, 66000, 0)).toBeLessThan(0)
	expect(displayLifetime({ ...track, positionMs: 119000 }, 0, 5)).toBe(2500)
})

it.each([5, 10, 30] as const)(
	'keeps the %i second deadline across paused seeks and delay changes',
	(hideAfter) => {
		const paused = { ...track, playing: false }
		const start = pauseStart(track, paused)
		expect(start).toBe(1000)
		const elapsed = hideAfter * 1000 - 1
		const seek = {
			...paused,
			positionMs: 45000,
			updatedAt: paused.updatedAt + elapsed,
		}
		expect(pauseStart(paused, seek, start)).toBe(start)
		expect(displayLifetime(seek, elapsed, hideAfter)).toBe(1)
		expect(displayLifetime(seek, elapsed + 1, hideAfter)).toBe(0)
		expect(displayLifetime(seek, elapsed + 1, 0)).toBeNull()
	}
)

it('resets the pause clock on resume, clear and track change', () => {
	const paused = { ...track, playing: false }
	expect(pauseStart(paused, track, 500)).toBeUndefined()
	expect(pauseStart(paused, null, 500)).toBeUndefined()
	expect(pauseStart(paused, { ...paused, id: 'spotify:track:2' }, 500)).toBe(
		1000
	)
})
