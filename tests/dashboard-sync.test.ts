import { afterEach, expect, it, vi } from 'vite-plus/test'
import {
	createSync,
	type SyncState,
} from '../apps/web/src/features/dashboard/dashboard-sync'
import { defaults, type Appearance } from '@boxscast/shared/appearance'
import type { ConfigUpdate } from '@boxscast/shared/config'

function snapshot(revision: number, appearance: Appearance = defaults) {
	return {
		type: 'config.snapshot' as const,
		revision,
		updatedAt: 1,
		config: { schemaVersion: 1 as const, appearance },
	}
}
function setup() {
	vi.useFakeTimers()
	const updates: Array<ConfigUpdate> = []
	const states: Array<SyncState> = []
	const reconnect = vi.fn()
	const sync = createSync(
		(update) => {
			updates.push(update)
			return true
		},
		(state) => states.push(state),
		reconnect
	)
	sync.message(snapshot(1))
	return { sync, updates, reconnect, last: () => states.at(-1) }
}
afterEach(() => {
	vi.useRealTimers()
})

it('previews immediately, coalesces color changes and serializes saves on matching acknowledgements', () => {
	const { sync, updates, last } = setup()
	sync.edit({ accent: '#123456' })
	vi.advanceTimersByTime(100)
	sync.edit({ accent: '#abcdef' })
	expect(last()?.appearance.accent).toBe('#abcdef')
	vi.advanceTimersByTime(149)
	expect(updates).toHaveLength(0)
	vi.advanceTimersByTime(1)
	const first = updates[0]
	expect(first.config.appearance.accent).toBe('#abcdef')
	sync.edit({ progress: false })
	sync.message({
		...snapshot(2, first.config.appearance),
		type: 'config.updated',
	})
	sync.message({ type: 'config.saved', revision: 2, requestId: 'another' })
	vi.advanceTimersByTime(500)
	expect(updates).toHaveLength(1)
	expect(last()?.status).toBe('Saving')
	// A fast acknowledgement during a color drag must not bypass the debounce.
	sync.edit({ accent: '#112233' })
	vi.advanceTimersByTime(40)
	vi.setSystemTime(Date.now() - 60000)
	sync.message({
		type: 'config.saved',
		revision: 2,
		requestId: first.requestId,
	})
	vi.advanceTimersByTime(109)
	expect(updates).toHaveLength(1)
	vi.advanceTimersByTime(1)
	expect(updates[1]).toMatchObject({
		baseRevision: 2,
		config: { appearance: { progress: false, accent: '#112233' } },
	})
	sync.message({
		type: 'config.saved',
		revision: 3,
		requestId: updates[1].requestId,
	})
	expect(last()?.status).toBe('Saved')
	sync.message(snapshot(1))
	expect(last()?.appearance.progress).toBe(false)
})

it('keeps the draft on conflict and retries only by explicit choice against the newest revision', () => {
	const { sync, updates, last } = setup()
	sync.edit({ theme: 'Paper' })
	vi.advanceTimersByTime(150)
	sync.message({
		...snapshot(3, { ...defaults, theme: 'Clear' }),
		type: 'config.updated',
	})
	sync.message({
		...snapshot(2),
		type: 'config.conflict',
		requestId: updates[0].requestId,
	})
	expect(last()).toMatchObject({
		status: 'Conflict',
		appearance: { theme: 'Paper' },
	})
	sync.edit({ progress: false })
	vi.advanceTimersByTime(500)
	expect(updates).toHaveLength(1)
	sync.retry()
	expect(updates[1]).toMatchObject({
		baseRevision: 3,
		config: { appearance: { theme: 'Paper', progress: false } },
	})
	sync.message({ type: 'config.error', requestId: updates[1].requestId })
	expect(last()).toMatchObject({
		status: 'Sync failed',
		appearance: { theme: 'Paper' },
	})
	sync.discard()
	expect(last()?.appearance.theme).toBe('Clear')
})

it('does not replay interrupted changes or overwrite another tab during debounce', () => {
	const { sync, updates, reconnect, last } = setup()
	sync.edit({ artwork: false })
	sync.message({ ...snapshot(2), type: 'config.updated' })
	vi.advanceTimersByTime(500)
	expect(updates).toHaveLength(0)
	expect(last()?.status).toBe('Conflict')
	sync.interrupt()
	sync.edit({ progress: false })
	sync.message(snapshot(2))
	expect(last()).toMatchObject({
		status: 'Conflict',
		appearance: { artwork: false, progress: false },
	})
	sync.retry()
	sync.interrupt()
	sync.message(snapshot(3))
	expect(last()).toMatchObject({
		status: 'Conflict',
		appearance: { artwork: false },
	})
	expect(updates).toHaveLength(1)
	sync.retry()
	expect(updates[1].baseRevision).toBe(3)
	vi.advanceTimersByTime(15000)
	expect(last()?.status).toBe('Sync failed')
	sync.retry()
	expect(reconnect).toHaveBeenCalledOnce()
	expect(updates).toHaveLength(2)
	sync.message(snapshot(3))
	sync.retry()
	expect(updates[2].requestId).not.toBe(updates[1].requestId)
})

it('persists explicit defaults even when an unsaved room already looks identical', () => {
	vi.useFakeTimers()
	const send = vi.fn(() => true)
	const sync = createSync(send, vi.fn(), vi.fn())
	sync.message(snapshot(0))
	sync.edit(defaults)
	vi.advanceTimersByTime(150)
	expect(send).toHaveBeenCalledWith(
		expect.objectContaining({
			baseRevision: 0,
			config: { schemaVersion: 1, appearance: defaults },
		})
	)
	sync.dispose()
})
