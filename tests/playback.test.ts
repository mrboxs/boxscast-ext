import { expect, it } from 'vite-plus/test'
import { positionAt, shouldPublish } from '../shared/playback'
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
