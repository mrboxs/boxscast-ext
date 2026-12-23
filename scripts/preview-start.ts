/// <reference types="node" />
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { readBuildOutput } from '@cloudflare/build-output-utils'
import {
	Miniflare,
	MiniflareWorkerConfigSchema,
	type WorkerOptions,
} from 'miniflare'
import { localServer } from './local-origin.ts'

async function worker(app: string) {
	const { workers } = await readBuildOutput(
		resolve(import.meta.dirname, '../apps', app)
	)
	const { config, bundleDir, assetsDir } = workers.default
	const { manifest } = config
	if (!manifest || !bundleDir || !assetsDir) {
		throw new Error('Build ' + app + ' before previewing')
	}
	const modules = Object.fromEntries(
		Object.entries(manifest.modules).map(([path, { type }]) => [
			path,
			{ type, contents: readFileSync(resolve(bundleDir, path), 'utf8') },
		])
	)
	return MiniflareWorkerConfigSchema.parse({
		...config,
		assets: {
			...config.assets,
			directory: assetsDir,
			hasUserWorker: true,
		},
		manifest: {
			modulesRoot: bundleDir,
			mainModule: manifest.mainModule,
			modules,
		},
	})
}

const [mode, app] = process.argv.slice(2)
const check = mode === '--check'
if (check) assert(app === 'web' || app === 'backend')
const backend = await worker('backend')
const web = app === 'backend' ? undefined : await worker('web')
const { host, port } = localServer()
const entry: WorkerOptions = {
	config: {
		...backend,
		env: {
			...backend.env,
			BOXSCAST_RECOVERY_KEY_V1: {
				type: 'text',
				value: randomBytes(32).toString('hex'),
			},
			...(web && { WEBSITE: { type: 'worker', worker: web.name } }),
		},
	},
}
const preview = new Miniflare({
	host,
	port,
	cf: false,
	enableDevRegistry: false,
	workers: web ? [entry, { config: web }] : [entry],
})
process.stdout.write((await preview.ready).href + '\n')
if (check) {
	try {
		await promisify(execFile)('vpx', ['scripts/ci/smoke.ts', 'local'], {
			env: { ...process.env, BOXSCAST_WEBSITE: web ? 'start' : 'v1' },
		})
		const suites = web
			? ['start', 'continuity', 'dashboard', 'overlay']
			: ['rooms']
		for (const suite of process.argv.includes('--smoke-only') ? [] : suites) {
			// The event loop must remain free to serve requests while the suite runs.
			const { stdout } = await promisify(execFile)(
				'vpx',
				['tests/' + suite + '.ts'],
				{
					timeout: 180000,
				}
			)
			process.stdout.write(stdout)
		}
	} finally {
		await preview.dispose()
	}
}
