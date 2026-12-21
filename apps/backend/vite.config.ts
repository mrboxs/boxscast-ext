import { resolve } from 'node:path'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { voidPlugin } from 'void'
import { localServer } from '../../scripts/local-origin.ts'
import { repoRoot, website } from '../../scripts/v1-website.ts'

const { host, port } = localServer()

export default defineConfig({
	...website,
	server: { host, port, strictPort: true },
	plugins: [
		...website.plugins,
		lazyPlugins(() => [voidPlugin({ persistTo: resolve(repoRoot, '.void') })]),
	],
	devtools: false,
})
