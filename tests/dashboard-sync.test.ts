import { afterEach, expect, it, vi } from 'vite-plus/test'
import { createSync, type SyncState } from '../src/dashboard-sync'
import { defaults, type Appearance } from '../shared/appearance'
import type { ConfigUpdate } from '../shared/config'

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
	const sync = createSync(
		(update) => {
			updates.push(update)
			return true
		},
		(state) => states.push(state)
	)
	sync.message(snapshot(1))
	return { sync, updates, last: () => states.at(-1) }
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
	sync.message({
		type: 'config.saved',
		revision: 2,
		requestId: first.requestId,
	})
	expect(updates[1]).toMatchObject({
		baseRevision: 2,
		config: { appearance: { progress: false, accent: '#abcdef' } },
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
	const { sync, updates, last } = setup()
	sync.edit({ artwork: false })
	sync.message({ ...snapshot(2), type: 'config.updated' })
	vi.advanceTimersByTime(500)
	expect(updates).toHaveLength(0)
	expect(last()?.status).toBe('Conflict')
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
	expect(updates[2].requestId).not.toBe(updates[1].requestId)
})

it('persists explicit defaults even when an unsaved room already looks identical', () => {
	vi.useFakeTimers()
	const send = vi.fn(() => true)
	const sync = createSync(send, vi.fn())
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
