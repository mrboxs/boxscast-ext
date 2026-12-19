import { afterEach, expect, it, vi } from 'vite-plus/test'
import { startPairing } from '../src/dashboard-session'

afterEach(() => vi.unstubAllGlobals())

it('strips the pairing fragment before exchange and reloads using only the cookie', async () => {
	const id = crypto.randomUUID()
	const pathname = '/dashboard/' + id
	const grant = 'g'.repeat(72)
	const location = { pathname, hash: '#' + grant }
	const replaceState = vi.fn(() => {
		location.hash = ''
	})
	const send = vi.fn(() => {
		expect(location.hash).toBe('')
		return Promise.resolve(new Response('{}'))
	})
	vi.stubGlobal('location', location)
	vi.stubGlobal('history', { replaceState, state: { key: 'page' } })
	vi.stubGlobal('fetch', send)
	expect(await startPairing(id)).toBe(id)
	expect(replaceState).toHaveBeenCalledWith({ key: 'page' }, '', pathname)
	expect(await startPairing(id)).toBe(id)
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
	const id = crypto.randomUUID()
	vi.stubGlobal('location', {
		pathname: '/dashboard/' + id,
		hash: '#grant',
	})
	vi.stubGlobal('history', { replaceState: vi.fn() })
	vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status })))
	expect(await startPairing(id)).toBe(result)
})
