import { resolve } from 'node:path'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { voidPlugin } from 'void'
import { localServer, secondaryPort } from '../../scripts/local-origin.ts'

const { host } = localServer()
const root = resolve(import.meta.dirname, '../..')

export default defineConfig(({ command, isPreview }) => ({
	// Dev serves the Vite client under the probe. Production assets must
	// carry the same prefix on disk for Cloudflare's asset router.
	base: command === 'serve' && !isPreview ? '/start/' : '/',
	build: { assetsDir: 'start/assets' },
	resolve: { tsconfigPaths: true },
	server: {
		host,
		port: secondaryPort(),
		strictPort: true,
		fs: {
			allow: [
				import.meta.dirname,
				resolve(root, 'src'),
				resolve(root, 'brand/web'),
				resolve(root, 'node_modules'),
			],
		},
	},
	plugins: lazyPlugins(() => [
		command === 'serve' &&
			!isPreview &&
			devtools({
				consolePiping: { enabled: false },
				eventBusConfig: { enabled: false },
			}),
		tailwindcss(),
		voidPlugin({ remoteBindings: false }),
		tanstackStart({ router: { basepath: '/start' } }),
		react(),
		babel({ presets: [reactCompilerPreset()] }),
	]),
	devtools: false,
}))
