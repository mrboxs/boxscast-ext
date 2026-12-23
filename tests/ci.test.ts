/// <reference types="node" />
import { afterEach, expect, it, vi } from 'vite-plus/test'
import lock from '../apps/backend/void.lock.json' with { type: 'json' }
import {
	parseVoidConfig,
	rehearsalTargets,
} from '../scripts/ci/rehearsal-targets'
import { affected } from '../scripts/ci/scope'
import { release } from '../scripts/ci/website'

it('checks only the consumers of a scoped change', () => {
	const docs = { code: false, web: false, extension: false, backend: false }
	const web = { ...docs, code: true, web: true }
	const backend = { ...docs, code: true, backend: true }
	expect(affected(['docs/compatibility.md', 'docs/images/x.png'])).toEqual(docs)
	expect(affected(['apps/web/src/router.tsx', 'README.md'])).toEqual(web)
	expect(affected(['src/main.tsx'])).toEqual(web)
	expect(affected(['apps/backend/index.html'])).toEqual({
		...web,
		backend: true,
	})
	expect(affected(['PRIVACY.md'])).toEqual(web)
	expect(affected(['brand/logos/symbol-white.svg'])).toEqual({
		...web,
		extension: true,
	})
	expect(affected(['apps/backend/server/retention.ts'])).toEqual(backend)
	expect(affected(['tests/rooms.ts'])).toEqual(backend)
	expect(affected(['tests/continuity.ts'])).toEqual(web)
	expect(affected(['tests/rooms.ts', 'tests/continuity.ts'])).toEqual({
		...web,
		backend: true,
	})
	expect(affected(['apps/backend/middleware/website.ts'])).toEqual({
		...web,
		backend: true,
	})
	expect(affected(['apps/extension/src/session.ts'])).toEqual({
		...docs,
		code: true,
		extension: true,
	})
	expect(affected(['apps/backend/env.ts', 'src/Landing.tsx'])).toEqual({
		...web,
		backend: true,
	})
	for (const file of [
		'bun.lock',
		'packages/shared/src/protocol.ts',
		'vite.config.ts',
		'tests/upgrade.ts',
		'tests/publisher.ts',
		'.github/workflows/check.yml',
		'unknown',
	]) {
		expect(affected([file])).toEqual({ ...web, backend: true, extension: true })
	}
})

it('isolates the rehearsal Workers and their rate limits from production', () => {
	const { staging, preview } = rehearsalTargets
	expect(staging.name).toBe('boxscast-ext-staging')
	expect(staging.service).toBe('boxscast-web-staging')
	expect(preview.name).toBe('boxscast-ext-preview')
	expect(preview.service).toBe('boxscast-web')
	const ids = [
		...lock.resolved.ratelimits.map((limit) => limit.namespace_id),
		staging.SESSION_LIMIT,
		staging.SOCKET_LIMIT,
		preview.SESSION_LIMIT,
		preview.SOCKET_LIMIT,
	]
	expect(new Set(ids).size).toBe(ids.length)
})

it('validates both fresh and previously deployed Void configuration', () => {
	const config = JSON.stringify(lock.resolved)
	expect(parseVoidConfig(config)).toEqual(lock.resolved)
	expect(
		parseVoidConfig('// void:published-traffic:v1:fixture\n' + config)
	).toEqual(lock.resolved)
	expect(() => parseVoidConfig('// unexpected\n' + config)).toThrow()
	expect(() =>
		parseVoidConfig('// void:published-traffic:v1:fixture\n{')
	).toThrow()
})

it('restricts retained assets to fingerprinted client files in a single directory', () => {
	const revision = 'a'.repeat(40)
	const manifest = (name: string) =>
		release.safeParse({
			stage: 'production',
			revision,
			assets: { [name]: 'b'.repeat(64) },
		}).success
	expect(manifest('index-Dc3gTOkr.js')).toBe(true)
	for (const name of [
		'../escape.js',
		'nested/file.js',
		'index.html',
		'index.js',
		'index.js?x',
		'index.js.map',
	]) {
		expect(manifest(name)).toBe(false)
	}
})

const namespace = 'a'.repeat(32)
const bindings = [
	{ type: 'secret_text', name: 'BOXSCAST_RECOVERY_KEY_V1' },
	{
		type: 'durable_object_namespace',
		name: 'RoomsIdWs',
		class_name: 'RoomsIdWs',
		namespace_id: namespace,
	},
	...lock.resolved.ratelimits.map(({ name, namespace_id }) => ({
		name,
		namespace_id,
		type: 'ratelimit',
	})),
]

afterEach(() => {
	vi.unstubAllGlobals()
	vi.unstubAllEnvs()
	vi.restoreAllMocks()
	vi.resetModules()
})

it.each([
	['staging-v1', 'staging', 'GET'],
	['public', undefined, 'GET'],
	['public', 'production', 'POST'],
] as const)(
	'probes %s from the %s job with %s',
	async (target, stage, method) => {
		vi.stubEnv('BOXSCAST_WEBSITE', 'v1')
		vi.stubEnv('BOXSCAST_WEB_STAGE', stage)
		vi.spyOn(process, 'argv', 'get').mockReturnValue([
			'node',
			'smoke.ts',
			target,
		])
		const requests: Array<string> = []
		vi.stubGlobal('fetch', (url: string, options: RequestInit) => {
			const { pathname } = new URL(url)
			if (pathname === '/api/missing') {
				requests.push(options.method ?? 'GET')
				return Promise.resolve(new Response('Not found', { status: 404 }))
			}
			if (pathname === '/') {
				const home =
					'<title>Boxscast · Now Playing</title><script src="/assets/app.js"></script><link href="/assets/app.css">'
				return Promise.resolve(
					new Response(home, { headers: { 'Content-Type': 'text/html' } })
				)
			}
			const type = pathname.endsWith('.js') ? 'text/javascript' : 'text/css'
			return Promise.resolve(
				new Response('', { headers: { 'Content-Type': type } })
			)
		})
		await import('../scripts/ci/smoke')
		expect(requests).toEqual([method])
	}
)

const activeVersion = crypto.randomUUID()

function simulate(
	app: 'web' | 'backend',
	resources: Array<{ name: string; type: string }>,
	{
		cron = '*/15 * * * *',
		attachment,
		expectedVersion,
	}: {
		cron?: string
		attachment?: 'route' | 'domain'
		expectedVersion?: string
	} = {}
) {
	const backend = app === 'backend'
	const responses = new Map<string, unknown>([
		[
			'deployments',
			{
				deployments: [
					{ versions: [{ version_id: activeVersion, percentage: 100 }] },
				],
			},
		],
		[activeVersion, { resources: { bindings: resources } }],
		['schedules', { schedules: backend ? [{ cron }] : [] }],
		['subdomain', { enabled: backend, previews_enabled: backend }],
	])
	vi.stubGlobal('fetch', (url: string) => {
		const path = new URL(url).pathname
		if (!backend && !path.includes('/scripts/')) {
			const route = path.endsWith('/routes')
			expect(url).toContain(
				route
					? '/workers/services/boxscast-web-staging/environments/production/routes?show_zonename=true'
					: '/workers/domains?service=boxscast-web-staging'
			)
			const attached = attachment === (route ? 'route' : 'domain')
			return Promise.resolve(
				Response.json({ success: true, result: attached ? [{}] : [] })
			)
		}
		expect(path).toContain(
			'/workers/scripts/' +
				(backend ? 'boxscast-ext' : 'boxscast-web-staging') +
				'/'
		)
		return Promise.resolve(
			Response.json({
				success: true,
				result: responses.get(path.split('/').pop() ?? ''),
			})
		)
	})
	vi.stubEnv('CLOUDFLARE_API_TOKEN', 'test')
	vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', lock.resolved.account_id)
	vi.stubEnv('ROOMS_NAMESPACE_ID', namespace)
	vi.stubEnv('BOXSCAST_WEB_STAGE', 'staging')
	vi.spyOn(process, 'argv', 'get').mockReturnValue([
		'node',
		'live.ts',
		app,
		...(expectedVersion ? ['after', expectedVersion] : ['before']),
	])
	return import('../scripts/ci/live')
}

it('accepts the original room deployment', async () => {
	await simulate('backend', bindings)
})
it('verifies the recorded backend version and V1 routing after recovery', async () => {
	vi.stubEnv('BOXSCAST_WEBSITE', 'v1')
	await simulate('backend', bindings, { expectedVersion: activeVersion })
})
it('rejects the wrong active website version even at 100% traffic', async () => {
	await expect(
		simulate('web', [], { expectedVersion: crypto.randomUUID() })
	).rejects.toThrow('Unexpected active version')
})
it('never infers V1 recovery from an invalid routing choice', async () => {
	vi.stubEnv('BOXSCAST_WEBSITE', 'invalid')
	await expect(
		simulate('backend', bindings, { expectedVersion: activeVersion })
	).rejects.toThrow('Set the expected backend routing')
})
it('blocks deployment without the original room namespace', async () => {
	await expect(
		simulate(
			'backend',
			bindings.filter((b) => b.name !== 'RoomsIdWs')
		)
	).rejects.toThrow('Unexpected room namespace')
})
it('blocks deployment without the recovery binding', async () => {
	await expect(simulate('backend', bindings.slice(1))).rejects.toThrow(
		'Missing recovery secret'
	)
})
it('rejects a different cleanup schedule', async () => {
	await expect(
		simulate('backend', bindings, { cron: '0 0 * * *' })
	).rejects.toThrow()
})
it('blocks a website with a recovery secret', async () => {
	await expect(simulate('web', bindings.slice(0, 1))).rejects.toThrow(
		'Unexpected private website binding'
	)
})
it.each(['route', 'domain'] as const)(
	'rejects a private Worker with a public %s',
	async (attachment) => {
		await expect(simulate('web', [], { attachment })).rejects.toThrow(
			'Unexpected public website ' + attachment
		)
	}
)
