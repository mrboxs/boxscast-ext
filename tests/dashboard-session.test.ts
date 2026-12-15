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
	vi.stubGlobal('history', { replaceState })
	vi.stubGlobal('fetch', send)
	expect(await startPairing()).toBe(id)
	expect(replaceState).toHaveBeenCalledWith(null, '', pathname)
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
