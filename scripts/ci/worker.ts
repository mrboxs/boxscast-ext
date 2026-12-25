import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { readBuildOutput } from '@cloudflare/build-output-utils'
import { parseVoidConfig, rehearsalTargets } from './rehearsal-targets.ts'
import baseline from './m0-assets.json' with { type: 'json' }
import lock from '../../apps/backend/void.lock.json' with { type: 'json' }

const app = process.argv[2]
const target = process.argv.at(3)
assert(app === 'web' || app === 'backend')
assert(
	target === undefined ||
		(app === 'backend' &&
			(target === 'staging' || target === 'preview' || target === 'production'))
)
const rehearsal =
	target === 'staging' || target === 'preview'
		? rehearsalTargets[target]
		: undefined
const dir = 'apps/' + app
const generated = parseVoidConfig(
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
assert.equal(config.previewUrls, app === 'backend' && !rehearsal)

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
	// The native Worker must never ship a second website.
	const expected =
		target === 'production'
			? Object.keys(baseline).map((name) => 'assets/' + name)
			: []
	const files = readdirSync(assetsDir, { recursive: true, withFileTypes: true })
		.filter((file) => file.isFile())
		.map((file) =>
			relative(assetsDir, join(file.parentPath, file.name)).split(sep).join('/')
		)
		.filter((file) => file !== '.vite/manifest.json')
	assert.deepEqual(files.toSorted(), expected.toSorted())
	if (target === 'production') {
		for (const [name, digest] of Object.entries(baseline)) {
			const data: Uint8Array = readFileSync(join(assetsDir, 'assets', name))
			assert.equal(
				createHash('sha256').update(data).digest('hex'),
				digest,
				name
			)
		}
	}
	assert.equal(config.assets?.notFoundHandling, 'none')
	assert.deepEqual(config.assets.runWorkerFirst, ['/**'])
	const name = rehearsal?.name ?? 'boxscast-ext'
	const service = rehearsal?.service ?? 'boxscast-web'
	assert.equal(config.name, name)
	assert.equal(lock.resolved.name, name)
	assert.equal(lock.resolved.workers_dev, true)
	assert.equal(lock.resolved.preview_urls, !rehearsal)
	assert.deepEqual(Reflect.get(lock.resolved, 'services'), [
		{ binding: 'WEBSITE', service },
	])
	assert.deepEqual(generated, lock.resolved)
	assert.deepEqual(parseVoidConfig(lock.text), lock.resolved)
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
		// Void injects metadata into a direct deployment build for readiness checks.
		...(rehearsal &&
			config.env?.__VOID_VERSION_METADATA && {
				__VOID_VERSION_METADATA: { type: 'version-metadata' },
			}),
		WEBSITE: { type: 'worker', worker: service },
		BOXSCAST_RECOVERY_KEY_V1: { type: 'secret' },
		RoomsIdWs: {
			type: 'durable-object',
			worker: name,
			exportName: 'RoomsIdWs',
		},
		SESSION_LIMIT: {
			type: 'rate-limit',
			namespace: rehearsal?.SESSION_LIMIT ?? '582013',
			simple: { limit: 10, period: 60 },
		},
		SOCKET_LIMIT: {
			type: 'rate-limit',
			namespace: rehearsal?.SOCKET_LIMIT ?? '582014',
			simple: { limit: 60, period: 60 },
		},
		ASSETS: { type: 'assets' },
	})
}
process.stdout.write(config.name + ' deployment contract passed\n')
