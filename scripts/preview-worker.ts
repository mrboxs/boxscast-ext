import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { readBuildOutput } from '@cloudflare/build-output-utils'
import { MiniflareWorkerConfigSchema, type WorkerOptions } from 'miniflare'

export async function worker(
	app: string,
	directory = resolve(import.meta.dirname, '../apps', app)
) {
	const { workers } = await readBuildOutput(directory)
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

export function localBackend(
	backend: Awaited<ReturnType<typeof worker>>,
	key: string,
	web?: string
): WorkerOptions {
	return {
		config: {
			...backend,
			env: {
				...backend.env,
				BOXSCAST_RECOVERY_KEY_V1: {
					type: 'text',
					value: key,
				},
				...(web && { WEBSITE: { type: 'worker', worker: web } }),
			},
		},
	}
}
