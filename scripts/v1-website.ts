import { resolve } from 'node:path'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { lazyPlugins } from 'vite-plus'
import { brandDir, licenseAliases } from './website-assets.ts'

export const repoRoot = resolve(import.meta.dirname, '..')

// The V1 Worker and the standalone SPA preview share one HTML entry.
export const website = {
	root: resolve(repoRoot, 'apps/backend'),
	publicDir: brandDir,
	build: { license: { fileName: 'third-party-licenses.txt' } },
	resolve: {
		alias: {
			...licenseAliases,
			'@': resolve(repoRoot, 'src'),
			'/src': resolve(repoRoot, 'src'),
		},
	},
	plugins: lazyPlugins(() => [
		react(),
		babel({ presets: [reactCompilerPreset()] }),
		tailwindcss(),
	]),
}
