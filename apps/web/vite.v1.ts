import { resolve } from 'node:path'
import { defineConfig } from 'vite-plus'
import { secondaryPort } from '../../scripts/local-origin.ts'
import { repoRoot, website } from '../../scripts/v1-website.ts'

// A standalone SPA preview must not overwrite the native Worker's assets.
export default defineConfig({
	...website,
	// V1 optimizes different dependencies under the same root.
	cacheDir: resolve(repoRoot, 'node_modules/.vite-web'),
	server: {
		port: secondaryPort(),
		// Serve only SPA inputs so V1 state under .void stays private.
		fs: {
			allow: [
				resolve(website.root, 'index.html'),
				resolve(repoRoot, 'src'),
				resolve(repoRoot, 'apps/web/src/features'),
				resolve(repoRoot, 'packages/shared/src'),
				resolve(repoRoot, 'brand'),
				resolve(repoRoot, 'node_modules'),
			],
		},
	},
	build: {
		...website.build,
		outDir: resolve(repoRoot, 'dist/web'),
		emptyOutDir: true,
	},
	devtools: false,
})
