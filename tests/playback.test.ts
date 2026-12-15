import { defaults } from '../shared/appearance'
import { expect, it } from 'vite-plus/test'
import {
	createBroadcastState,
	displayLifetime,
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
		playback.parse({ type: 'playback', track: { ...track, extra: true } }).track
	).toEqual(track)
})

it('publishes artwork arriving after the initial track snapshot', () => {
	expect(shouldPublish(track, { ...track, artworkId: 'a'.repeat(40) })).toBe(
		true
	)
	expect(playback.safeParse({ type: 'playback', track }).success).toBe(true)
})

it('clears hidden pauses once and keeps them hidden on reconnect', () => {
	const sync = createBroadcastState()
	const paused = { ...track, playing: false }
	expect(sync(track, 5)).toEqual(track)
	expect(sync(paused, 5)).toEqual(paused)
	expect(sync({ ...paused, updatedAt: 5999 }, 5)).toBeUndefined()
	expect(sync({ ...paused, updatedAt: 6000 }, 5)).toBeNull()
	expect(sync({ ...paused, updatedAt: 80000 }, 5)).toBeUndefined()
	expect(sync({ ...paused, updatedAt: 90000 }, 5, true)).toBeNull()
	expect(sync({ ...paused, updatedAt: 100000 }, 0, true)).toMatchObject({
		playing: false,
	})
	expect(sync({ ...track, updatedAt: 101000 }, 5)).toMatchObject({
		playing: true,
	})
})

it('stays silent during idle and indefinite pauses while retaining changes', () => {
	const sync = createBroadcastState()
	const paused = { ...track, playing: false }
	expect(sync(null, 0)).toBeUndefined()
	expect(sync(paused, 0)).toEqual(paused)
	for (let second = 1; second <= 86400; second++) {
		if (sync({ ...paused, updatedAt: 1000 + second * 1000 }, 0) !== undefined) {
			throw new Error('Unexpected paused sync')
		}
	}
	expect(sync({ ...paused, positionMs: 40000 }, 0)).toMatchObject({
		positionMs: 40000,
	})
	expect(sync(null, 0)).toBeNull()
	expect(sync(null, 0)).toBeUndefined()
})

it('keeps the original expiry when OBS reloads or reconnects', () => {
	expect(displayLifetime(track, 64000)).toBe(1000)
	expect(displayLifetime(track, 66000)).toBeLessThan(0)
	expect(displayLifetime({ ...track, positionMs: 119000 }, 0)).toBe(2500)
	const paused = { ...track, playing: false }
	expect(displayLifetime(paused, 4000)).toBe(1000)
	expect(
		displayLifetime(
			{ ...paused, appearance: { ...defaults, hideAfter: 0 } },
			90000
		)
	).toBeNull()
})

it.each([5, 10, 30] as const)(
	'keeps the %i second pause deadline across forced appearance updates',
	(hideAfter) => {
		const sync = createBroadcastState()
		const paused = {
			...track,
			playing: false,
			appearance: { ...defaults, hideAfter },
		}
		const elapsed = hideAfter * 1000 - 1
		expect(sync(paused, hideAfter)).toEqual(paused)
		const edited = {
			...paused,
			updatedAt: paused.updatedAt + elapsed,
			appearance: { ...paused.appearance, progress: false },
		}
		expect(sync(edited, hideAfter, true)).toEqual(edited)
		expect(displayLifetime(edited, elapsed)).toBe(1)
		expect(
			sync({ ...edited, updatedAt: edited.updatedAt + 1 }, hideAfter)
		).toBeNull()
		expect(displayLifetime(edited, elapsed + 1)).toBe(0)
	}
)

it('starts a new pause deadline when the paused track changes', () => {
	const sync = createBroadcastState()
	const paused = { ...track, playing: false }
	sync(paused, 5)
	const next = { ...paused, id: 'spotify:track:2', updatedAt: 5900 }
	expect(sync(next, 5)).toEqual(next)
	expect(sync({ ...next, updatedAt: 6000 }, 5)).toBeUndefined()
	expect(sync({ ...next, updatedAt: 10900 }, 5)).toBeNull()
})
