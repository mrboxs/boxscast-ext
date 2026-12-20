import { resolve } from 'node:path'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { localServer } from '../../scripts/local-origin.ts'

const root = resolve(import.meta.dirname, '../..')

export const website = {
	publicDir: 'brand/web',
	build: { license: { fileName: 'third-party-licenses.txt' } },
	resolve: { alias: { '@': resolve(root, 'src') } },
	plugins: lazyPlugins(() => [
		react(),
		babel({ presets: [reactCompilerPreset()] }),
		tailwindcss(),
	]),
}

// A standalone SPA preview must not overwrite the native Worker's assets.
export default defineConfig({
	...website,
	root,
	// V1 optimizes different dependencies under the same root.
	cacheDir: 'node_modules/.vite-web',
	server: {
		port: localServer().port === 5174 ? 5175 : 5174,
		// Serve only SPA inputs so V1 state under .void stays private.
		fs: {
			allow: [
				'index.html',
				'src',
				'packages/shared/src',
				'brand',
				'node_modules',
			],
		},
	},
	build: { ...website.build, outDir: 'dist/web' },
	devtools: false,
})
