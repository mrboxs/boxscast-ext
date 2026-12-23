/// <reference types="node" />
import { afterEach, expect, it, vi } from 'vite-plus/test'
import lock from '../apps/backend/void.lock.json' with { type: 'json' }
import { affected } from '../scripts/ci/scope'
import { release } from '../scripts/ci/website'

it('checks only the consumers of a scoped change', () => {
	const docs = { code: false, web: false, extension: false, backend: false }
	const web = { ...docs, code: true, web: true }
	const backend = { ...docs, code: true, backend: true }
	expect(affected(['docs/compatibility.md', 'docs/images/x.png'])).toEqual(docs)
	expect(affected(['apps/web/src/router.tsx', 'README.md'])).toEqual(web)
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

function simulate(
	app: 'web' | 'backend',
	resources: Array<{ name: string; type: string }>,
	cron = '*/15 * * * *',
	attachment?: 'route' | 'domain'
) {
	const backend = app === 'backend'
	const id = crypto.randomUUID()
	const responses = new Map<string, unknown>([
		[
			'deployments',
			{ deployments: [{ versions: [{ version_id: id, percentage: 100 }] }] },
		],
		[id, { resources: { bindings: resources } }],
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
		'before',
	])
	return import('../scripts/ci/live')
}

it('accepts the original room deployment', async () => {
	await simulate('backend', bindings)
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
	await expect(simulate('backend', bindings, '0 0 * * *')).rejects.toThrow()
})
it('blocks a website with a recovery secret', async () => {
	await expect(simulate('web', bindings.slice(0, 1))).rejects.toThrow(
		'Unexpected private website binding'
	)
})
it.each(['route', 'domain'] as const)(
	'rejects a private Worker with a public %s',
	async (attachment) => {
		await expect(simulate('web', [], undefined, attachment)).rejects.toThrow(
			'Unexpected public website ' + attachment
		)
	}
)
