/// <reference types="node" />
import { appendFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it, vi } from 'vite-plus/test'
import { compareUsage } from '../scripts/ci/usage'

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn() }))
vi.mock(import('node:fs'), async (original) => ({
	...(await original()),
	appendFileSync: vi.fn(),
}))

afterEach(() => {
	vi.unstubAllGlobals()
	vi.unstubAllEnvs()
	vi.restoreAllMocks()
	vi.clearAllMocks()
	vi.resetModules()
})

const current = 'a'.repeat(40)
const previous = 'b'.repeat(40)

function probe(target: string, revisions: Array<string>) {
	vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'smoke.ts', target])
	vi.spyOn(console, 'warn').mockImplementation(() => undefined)
	vi.stubEnv('BOXSCAST_WEB_STAGE', target === 'staging' ? 'staging' : undefined)
	vi.stubEnv('GITHUB_OUTPUT', 'output')
	vi.stubEnv('GITHUB_SHA', current)
	vi.stubEnv('WEB_REVISION', previous)
	vi.stubEnv('VITE_BOXSCAST_LOCAL_PORT', '5173')
	let reads = 0
	vi.stubGlobal('fetch', (url: string) => {
		const path = new URL(url).pathname
		switch (path) {
			case '/':
				return new Response(
					'<title>Boxscast · Now Playing</title><script src="/start/assets/app-12345678.js"></script><link href="/start/assets/app-12345678.css">',
					{ headers: { 'Content-Type': 'text/html' } }
				)
			case '/api/missing':
				return new Response(null, { status: 404 })
			case '/start/assets/app-12345678.js':
				return new Response('', {
					headers: { 'Content-Type': 'text/javascript' },
				})
			case '/start/assets/app-12345678.css':
				return new Response('', { headers: { 'Content-Type': 'text/css' } })
			case '/start/check':
				return new Response('Boxscast', {
					status: 202,
					headers: { 'x-request-url': url },
				})
			case '/start/release.json':
				return Response.json({
					stage: target === 'staging' ? 'staging' : 'production',
					revision: revisions[Math.min(reads++, revisions.length - 1)],
					assets: { 'app-12345678.js': 'c'.repeat(64) },
				})
			default:
				throw new Error(path)
		}
	})
}

it.each(['staging', 'preview', 'public'])(
	'waits past five stale reads on %s and publishes only the verified web revision',
	async (target) => {
		probe(target, [...Array<string>(5).fill(previous), current])
		vi.stubEnv(
			'BOXSCAST_WEB_STAGE',
			target === 'staging' ? 'staging' : 'production'
		)
		await import('../scripts/ci/smoke')
		expect(delay).toHaveBeenCalledTimes(5)
		expect(appendFileSync).toHaveBeenCalledExactlyOnceWith(
			'output',
			'revision=' + current + '\n'
		)
	}
)

it('stops after 90 seconds of propagation delays without publishing a stale revision', async () => {
	probe('staging', [previous])
	await expect(import('../scripts/ci/smoke')).rejects.toThrow(
		'Check the active Worker'
	)
	expect(
		vi.mocked(delay).mock.calls.reduce((sum, [ms]) => sum + (ms ?? 0), 0)
	).toBe(90000)
	expect(appendFileSync).not.toHaveBeenCalled()
})

it('keeps the short retry budget for a malformed release', async () => {
	probe('staging', ['bad'])
	await expect(import('../scripts/ci/smoke')).rejects.toThrow()
	expect(delay).toHaveBeenCalledTimes(4)
	expect(console.warn).not.toHaveBeenCalled()
	expect(appendFileSync).not.toHaveBeenCalled()
})

it.each(['preview', 'public'])(
	'uses the bound website revision in the backend job on %s',
	async (target) => {
		probe(target, target === 'public' ? [current, previous] : [previous])
		await import('../scripts/ci/smoke')
		expect(delay).toHaveBeenCalledTimes(target === 'public' ? 1 : 0)
		expect(appendFileSync).toHaveBeenCalledExactlyOnceWith(
			'output',
			'revision=' + previous + '\n'
		)
	}
)

it('requires a verified preview revision before checking the public backend', async () => {
	probe('public', [current])
	vi.stubEnv('WEB_REVISION', undefined)
	const fetch = vi.fn()
	vi.stubGlobal('fetch', fetch)
	await expect(import('../scripts/ci/smoke')).rejects.toThrow()
	expect(fetch).not.toHaveBeenCalled()
	expect(appendFileSync).not.toHaveBeenCalled()
})

it.each(['website', 'api'])(
	'rejects a legacy SPA response on the %s probe',
	async (path) => {
		probe('local', [])
		const html = new Response(
			'<title>Boxscast · Now Playing</title><script src="/assets/app.js"></script>',
			{ headers: { 'Content-Type': 'text/html' } }
		)
		const fetchStart = globalThis.fetch
		vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
			const pathname = new URL(url).pathname
			if (pathname === '/api/missing') {
				expect(init.method ?? 'GET').toBe('GET')
				if (path === 'api') {
					return new Response('Not found', {
						status: 404,
						headers: { 'Content-Type': 'text/html' },
					})
				}
			}
			if (path === 'website' && pathname === '/') return html
			return fetchStart(url, init)
		})
		await expect(import('../scripts/ci/smoke')).rejects.toThrow(
			path === 'website' ? 'Missing /start/assets/.js' : 'API returned HTML'
		)
		expect(appendFileSync).not.toHaveBeenCalled()
	}
)
it('fails a broken local build immediately', async () => {
	probe('local', [])
	vi.stubGlobal('fetch', () => new Response(null, { status: 503 }))
	await expect(import('../scripts/ci/smoke')).rejects.toThrow()
	expect(delay).not.toHaveBeenCalled()
})

const usage = (requests: number, website: Array<unknown>) => ({
	errors: null,
	data: {
		viewer: {
			accounts: [
				{
					workersInvocationsAdaptive: [
						{ sum: { requests, errors: 0, cpuTimeUs: 10 } },
					],
					website,
				},
			],
		},
	},
})

it('compares Worker counters separately and distinguishes zero from no sample', () => {
	const rows = compareUsage(
		usage(10, []),
		usage(9, [{ sum: { requests: 5, errors: 0, cpuTimeUs: 7 } }])
	)
	expect(rows).toContainEqual({
		worker: 'boxscast-ext',
		metric: 'requests',
		v1: 10,
		start: 9,
		change: -1,
	})
	expect(rows).toContainEqual({
		worker: 'boxscast-web',
		metric: 'errors',
		v1: 'no sample',
		start: 0,
		change: 'n/a',
	})
})

it('rejects partial GraphQL data and missing Worker fields', () => {
	const valid = usage(10, [])
	expect(() =>
		compareUsage(valid, { ...valid, errors: [{ message: 'failed' }] })
	).toThrow('GraphQL')
	expect(() => compareUsage(valid, usage(10, [{}]))).toThrow('GraphQL')
})
