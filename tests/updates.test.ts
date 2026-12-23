import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import {
	cachedRelease,
	checkRelease,
	newerRelease,
} from '../apps/extension/src/updates'
import { version } from '../package.json'

beforeEach(() => {
	vi.useFakeTimers()
	const storage = new Map<string, string>()
	vi.stubGlobal('localStorage', {
		getItem: storage.get.bind(storage),
		setItem: storage.set.bind(storage),
		removeItem: storage.delete.bind(storage),
	})
})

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

it('preserves the cached notice on a temporary failure and clears withdrawn releases', async () => {
	const request = vi.fn<typeof fetch>()
	vi.stubGlobal('fetch', request)
	const check = (response: Response) => {
		vi.advanceTimersByTime(86_400_000)
		request.mockResolvedValueOnce(response)
		return checkRelease()
	}
	const stable = (tag: string) =>
		Response.json({ tag_name: tag, draft: false, prerelease: false })
	for (const withdrawn of [
		stable('v' + version),
		stable('0.0.0'),
		new Response(null, { status: 404 }),
	]) {
		await expect(check(stable('100.0.0'))).resolves.toBe('100.0.0')
		await expect(
			check(new Response(null, { status: 503 }))
		).resolves.toBeUndefined()
		expect(cachedRelease()).toBe('100.0.0')
		await expect(check(withdrawn)).resolves.toBeNull()
		expect(cachedRelease()).toBeUndefined()
	}
})
