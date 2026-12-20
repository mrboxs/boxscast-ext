import { resolve } from 'node:path'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, lazyPlugins } from 'vite-plus'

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
	build: { ...website.build, outDir: 'dist/web' },
	devtools: false,
})
