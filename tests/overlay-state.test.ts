import { afterEach, expect, it, vi } from 'vite-plus/test'
import { defaults, type Appearance } from '@boxscast/shared/appearance'
import { createOverlayState } from '../apps/web/src/features/overlay/lib/overlay-state'

const track = {
	id: 'song',
	title: 'Title',
	artist: 'Artist',
	durationMs: 180000,
	positionMs: 3000,
	playing: false,
	updatedAt: 0,
}
function setup() {
	vi.useFakeTimers()
	const show = vi.fn()
	const apply = vi.fn()
	const { message, reset } = createOverlayState(show, apply)
	const config = (revision: number, hideAfter: Appearance['hideAfter']) =>
		message({
			type: 'config.updated',
			revision,
			updatedAt: Date.now(),
			config: { schemaVersion: 1, appearance: { ...defaults, hideAfter } },
		})
	message({ type: 'ready', role: 'viewer', protocol: 2 })
	return { show, apply, message, reset, config }
}
afterEach(() => {
	vi.useRealTimers()
})

it('changes visibility without replaying metadata and ignores stale revisions', () => {
	const { message, config, show, apply } = setup()
	config(1, 5)
	expect(show).not.toHaveBeenCalled()
	message({ type: 'playback', track, pausedForMs: 4000, ageMs: 0 })
	vi.advanceTimersByTime(1000)
	expect(show).toHaveBeenLastCalledWith(null)
	config(2, 0)
	expect(show).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'song' }))
	config(1, 5)
	expect(apply).toHaveBeenCalledTimes(2)
	vi.advanceTimersByTime(4000)
	config(3, 10)
	vi.advanceTimersByTime(1000)
	expect(show).toHaveBeenLastCalledWith(null)
	message({ type: 'playback', track: null })
	config(4, 0)
	expect(show).toHaveBeenLastCalledWith(null)
})

it('preserves playing expiry on edits and restores legacy fallback on reconnect', () => {
	const { message, config, show, apply, reset } = setup()
	message({
		type: 'playback',
		track: { ...track, playing: true },
		ageMs: 63000,
	})
	vi.advanceTimersByTime(1000)
	config(3, 0)
	vi.advanceTimersByTime(1000)
	expect(show).toHaveBeenLastCalledWith(null)
	reset()
	message({ type: 'ready', role: 'viewer' })
	message({
		type: 'playback',
		track: { ...track, appearance: defaults },
		ageMs: 2000,
	})
	expect(apply).toHaveBeenLastCalledWith(defaults)
	vi.advanceTimersByTime(3000)
	expect(show).toHaveBeenLastCalledWith(null)
})

it.each([0, 5, 10, 30] as const)(
	'keeps the %i second pause setting across reload, seek and a theme edit',
	(hideAfter) => {
		const { message, show, reset } = setup()
		const config = {
			schemaVersion: 1 as const,
			appearance: { ...defaults, hideAfter },
		}
		message({ type: 'config.snapshot', config, revision: 1, updatedAt: 1 })
		message({ type: 'playback', track, pausedForMs: 0 })
		vi.advanceTimersByTime(3000)
		reset()
		message({ type: 'ready', role: 'viewer', protocol: 2 })
		message({ type: 'config.snapshot', config, revision: 1, updatedAt: 1 })
		message({
			type: 'playback',
			track: { ...track, positionMs: 45000 },
			pausedForMs: 3000,
			ageMs: 0,
		})
		vi.advanceTimersByTime(1000)
		message({
			type: 'config.updated',
			config: {
				...config,
				appearance: { ...config.appearance, theme: 'Paper' },
			},
			revision: 2,
			updatedAt: 2,
		})
		vi.advanceTimersByTime((hideAfter || 90) * 1000 - 4001)
		expect(show).toHaveBeenLastCalledWith(
			expect.objectContaining({ positionMs: 45000 })
		)
		vi.advanceTimersByTime(1)
		if (hideAfter) expect(show).toHaveBeenLastCalledWith(null)
		else {
			expect(show).toHaveBeenLastCalledWith(
				expect.objectContaining({ playing: false })
			)
		}
		message({ type: 'playback', track: { ...track, playing: true } })
		expect(show).toHaveBeenLastCalledWith(
			expect.objectContaining({ playing: true })
		)
	}
)
