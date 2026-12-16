import { afterEach, expect, it, vi } from 'vite-plus/test'
import { cachedRelease, checkRelease, newerRelease } from '../extension/updates'

afterEach(() => {
	vi.unstubAllGlobals()
	vi.useRealTimers()
})

it('compares stable GitHub tags numerically, including upgrades from release candidates', () => {
	expect(newerRelease('v1.10.0', '1.9.9')).toBe('1.10.0')
	expect(newerRelease('1.0.0', '1.0.0-rc.1')).toBe('1.0.0')
	for (const tag of [
		'1.0.0',
		'v0.9.0',
		'v2.0.0-beta.1',
		'v01.0.0',
		'<a>',
		null,
	]) {
		expect(newerRelease(tag, '1.0.0')).toBeUndefined()
	}
})

it('limits checks to once per day, tolerates failures and only announces a release once', async () => {
	vi.useFakeTimers()
	const storage = new Map<string, string>()
	vi.stubGlobal('localStorage', {
		getItem: storage.get.bind(storage),
		setItem: storage.set.bind(storage),
	})
	const request = vi
		.fn<typeof fetch>()
		.mockRejectedValueOnce(new Error('Offline'))
		.mockResolvedValueOnce(
			Response.json({ tag_name: 'v100.0.0', draft: false, prerelease: true })
		)
		.mockImplementation(() =>
			Promise.resolve(
				Response.json({ tag_name: 'v100.0.0', draft: false, prerelease: false })
			)
		)
	vi.stubGlobal('fetch', request)
	await Promise.all([checkRelease(), checkRelease()])
	expect(request).toHaveBeenCalledOnce()
	for (const result of [undefined, '100.0.0', undefined]) {
		vi.advanceTimersByTime(86_400_000)
		await expect(checkRelease()).resolves.toBe(result)
	}
	expect(request).toHaveBeenCalledTimes(4)
	expect(cachedRelease()).toBe('100.0.0')
})
