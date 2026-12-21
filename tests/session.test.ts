import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'

const session = {
	id: crypto.randomUUID(),
	publisherToken: 'p'.repeat(72),
	viewerToken: 'v'.repeat(72),
}
const request = vi.fn<typeof fetch>()
const store = { getItem: vi.fn<() => string | null>(), setItem: vi.fn() }
beforeEach(() => {
	vi.useFakeTimers()
	vi.stubGlobal('__BOXSCAST_ORIGIN__', 'https://example.com')
	vi.stubGlobal('localStorage', store)
	vi.stubGlobal('fetch', request)
})
afterEach(() => {
	vi.resetAllMocks()
	vi.unstubAllGlobals()
	vi.useRealTimers()
})
it('keeps opt-in through an offline first launch and a temporary server failure', async () => {
	const { getSession, key } = await import('../apps/extension/src/session')
	request
		.mockRejectedValueOnce(new TypeError('Offline'))
		.mockResolvedValueOnce(new Response(null, { status: 503 }))
		.mockResolvedValueOnce(Response.json(session))
	const retry = vi.fn()
	const result = getSession(new AbortController().signal, retry)
	await vi.advanceTimersByTimeAsync(4500)
	await expect(result).resolves.toEqual(session)
	expect(retry).toHaveBeenCalledTimes(2)
	expect(store.setItem).toHaveBeenCalledWith(key, JSON.stringify(session))
})
it('reuses the saved room on Spotify restart', async () => {
	const { getSession } = await import('../apps/extension/src/session')
	store.getItem.mockReturnValue(JSON.stringify(session))
	await expect(
		getSession(new AbortController().signal, vi.fn())
	).resolves.toEqual(session)
	expect(request).not.toHaveBeenCalled()
})
it('respects rate limits and cancels retries when broadcasting is disabled', async () => {
	const { getSession } = await import('../apps/extension/src/session')
	request.mockResolvedValue(new Response(null, { status: 429 }))
	const controller = new AbortController()
	const result = getSession(controller.signal, vi.fn())
	await vi.advanceTimersByTimeAsync(59000)
	expect(request).toHaveBeenCalledOnce()
	controller.abort()
	await expect(result).rejects.toMatchObject({ name: 'AbortError' })
	await vi.advanceTimersByTimeAsync(60000)
	expect(request).toHaveBeenCalledOnce()
	expect(store.setItem).not.toHaveBeenCalled()
})
