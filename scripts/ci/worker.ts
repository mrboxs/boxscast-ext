import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readBuildOutput } from '@cloudflare/build-output-utils'
import lock from '../../apps/backend/void.lock.json' with { type: 'json' }

const app = process.argv[2]
assert(app === 'web' || app === 'backend')
const dir = 'apps/' + app
const generated: unknown = JSON.parse(
	readFileSync(dir + '/.void-wrangler.jsonc', 'utf8')
)
const { workers } = await readBuildOutput(dir)
const { config, assetsDir, bundleDir } = workers.default
assert(assetsDir && bundleDir && config.manifest)
assert.equal(config.compatibilityDate, '2026-03-24')
assert.deepEqual(
	config.triggers ?? [],
	app === 'web' ? [] : [{ type: 'scheduled', schedule: '*/15 * * * *' }]
)
assert.equal(config.workersDev, app === 'backend')
assert.equal(config.previewUrls, app === 'backend')

if (app === 'web') {
	const stage = process.env.BOXSCAST_WEB_STAGE ?? 'production'
	assert(stage === 'staging' || stage === 'production')
	const name = stage === 'staging' ? 'boxscast-web-staging' : 'boxscast-web'
	assert.equal(config.name, name)
	assert.deepEqual(generated, {
		name,
		workers_dev: false,
		preview_urls: false,
		routes: [],
	})
	assert.deepEqual(config.env ?? {}, {})
	assert.deepEqual(config.exports ?? {}, {})
} else {
	const site = process.env.BOXSCAST_WEBSITE ?? 'v1'
	assert(site === 'v1' || site === 'start')
	assert.equal(config.name, 'boxscast-ext')
	assert.deepEqual(
		Reflect.get(lock.resolved, 'services'),
		site === 'start'
			? [{ binding: 'WEBSITE', service: 'boxscast-web' }]
			: undefined
	)
	assert.deepEqual(generated, lock.resolved)
	assert.deepEqual(JSON.parse(lock.text), lock.resolved)
	assert.deepEqual(lock.resolved.migrations, [
		{ tag: 'void-ws-v1', new_sqlite_classes: ['RoomsIdWs'] },
	])
	assert.deepEqual(lock.resolved.durable_objects.bindings, [
		{ name: 'RoomsIdWs', class_name: 'RoomsIdWs' },
	])
	assert.deepEqual(lock.resolved.routes, [])
	assert.deepEqual(config.exports, {
		RoomsIdWs: { type: 'durable-object', storage: 'sqlite' },
	})
	assert.deepEqual(config.env, {
		...(site === 'start' && {
			WEBSITE: { type: 'worker', worker: 'boxscast-web' },
		}),
		BOXSCAST_RECOVERY_KEY_V1: { type: 'secret' },
		RoomsIdWs: {
			type: 'durable-object',
			worker: 'boxscast-ext',
			exportName: 'RoomsIdWs',
		},
		SESSION_LIMIT: {
			type: 'rate-limit',
			namespace: '582013',
			simple: { limit: 10, period: 60 },
		},
		SOCKET_LIMIT: {
			type: 'rate-limit',
			namespace: '582014',
			simple: { limit: 60, period: 60 },
		},
		ASSETS: { type: 'assets' },
	})
}
process.stdout.write(config.name + ' deployment contract passed\n')
