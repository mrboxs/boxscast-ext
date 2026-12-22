/// <reference types="node" />
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

const backend = await worker('backend')
const web = await worker('web')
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
			WEBSITE: { type: 'worker', worker: web.name },
		},
	},
}
const preview = new Miniflare({
	host,
	port,
	cf: false,
	enableDevRegistry: false,
	workers: [entry, { config: web }],
})
process.stdout.write(new URL('/start/', await preview.ready).href + '\n')
