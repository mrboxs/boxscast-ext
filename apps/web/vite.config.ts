import { resolve } from 'node:path'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { voidPlugin } from 'void'
import { localServer, secondaryPort } from '../../scripts/local-origin.ts'
import { brandDir, licenseAliases } from '../../scripts/website-assets.ts'

const { host } = localServer()
const root = resolve(import.meta.dirname, '../..')

export default defineConfig(({ command, isPreview }) => ({
	publicDir: brandDir,
	build: {
		assetsDir: 'start/assets',
		license: { fileName: 'third-party-licenses.txt' },
	},
	resolve: { tsconfigPaths: true, alias: licenseAliases },
	server: {
		host,
		port: secondaryPort(),
		strictPort: true,
		// The public V1 server already handles its own HMR upgrades at /.
		ws: { path: '/__start_hmr' },
		fs: {
			allow: [
				import.meta.dirname,
				resolve(root, 'src'),
				brandDir,
				resolve(root, 'brand/logos'),
				resolve(root, 'PRIVACY.md'),
				resolve(root, 'LICENSE'),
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
		tanstackStart(),
		react(),
		babel({ presets: [reactCompilerPreset()] }),
	]),
	devtools: false,
}))
