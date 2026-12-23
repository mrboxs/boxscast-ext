import { afterEach, expect, it, vi } from 'vite-plus/test'
import { startPairing } from '../apps/web/src/features/dashboard/dashboard-session'

afterEach(() => vi.unstubAllGlobals())

it('strips the pairing fragment before exchange and reloads using only the cookie', async () => {
	const id = crypto.randomUUID()
	const pathname = '/dashboard/' + id
	const grant = 'g'.repeat(72)
	const location = { pathname, search: '?view=theme', hash: '#' + grant }
	const state = { __TSR_key: 'editor', __TSR_index: 1 }
	const replaceState = vi.fn(() => {
		location.hash = ''
	})
	const send = vi.fn(() => {
		expect(location.hash).toBe('')
		return Promise.resolve(new Response('{}'))
	})
	vi.stubGlobal('location', location)
	vi.stubGlobal('history', { replaceState, state })
	vi.stubGlobal('fetch', send)
	expect(await startPairing()).toBe(id)
	expect(replaceState).toHaveBeenCalledWith(
		state,
		'',
		pathname + location.search
	)
	expect(await startPairing()).toBe(id)
	expect(send).toHaveBeenCalledExactlyOnceWith(
		'/api/editor/' + id,
		expect.objectContaining({
			method: 'POST',
			cache: 'no-store',
			body: JSON.stringify({ action: 'pair', grant }),
		})
	)
})

it('opens the sample dashboard without making a pairing request', async () => {
	const send = vi.fn()
	vi.stubGlobal('location', { pathname: '/dashboard', hash: '' })
	vi.stubGlobal('fetch', send)
	expect(await startPairing()).toBeNull()
	expect(send).not.toHaveBeenCalled()
})

it.each([
	[401, 'expired'],
	[503, 'failed'],
] as const)('distinguishes a %i pairing response', async (status, result) => {
	vi.stubGlobal('location', {
		pathname: '/dashboard/' + crypto.randomUUID(),
		hash: '#grant',
	})
	vi.stubGlobal('history', { replaceState: vi.fn() })
	vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status })))
	expect(await startPairing()).toBe(result)
})
