import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { voidPlugin } from 'void'
import { localServer } from '../../scripts/local-origin.ts'
import { repoRoot, website } from '../../scripts/v1-website.ts'

export default defineConfig(({ command }) => {
	// Keep the same local recovery key and room storage across the move.
	const envFile = resolve(repoRoot, '.env')
	if (command === 'serve' && existsSync(envFile)) process.loadEnvFile(envFile)
	const { host, port } = localServer()
	return {
		...website,
		server: { host, port, strictPort: true },
		plugins: [
			...website.plugins,
			lazyPlugins(() => [
				voidPlugin({ persistTo: resolve(repoRoot, '.void') }),
			]),
		],
		devtools: false,
	}
})
