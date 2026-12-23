import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite-plus'
import { localServer } from '../../scripts/local-origin.ts'

const root = resolve(import.meta.dirname, '../..')
const hostedOrigin = 'https://boxscast-ext.isntboxs.workers.dev'
const local = process.env.BOXSCAST_ORIGIN === 'local'
const extensionOrigin = local
	? localServer().origin
	: (process.env.BOXSCAST_ORIGIN ?? hostedOrigin)

// Spicetify installs one JS file. Inline both assets from the same white mark.
const symbol = readFileSync(
	resolve(root, 'brand/logos/symbol-white.svg'),
	'utf8'
)
const modalCss = readFileSync(
	resolve(import.meta.dirname, 'src/modal.css'),
	'utf8'
).replace('__BOXSCAST_LOGO__', encodeURIComponent(symbol))

export default defineConfig({
	pack: {
		define: {
			__BOXSCAST_SYMBOL__: JSON.stringify(symbol),
			__BOXSCAST_MODAL_CSS__: JSON.stringify(modalCss),
			__BOXSCAST_ORIGIN__: JSON.stringify(extensionOrigin),
			__BOXSCAST_UPDATES__: JSON.stringify(extensionOrigin === hostedOrigin),
		},
		entry: { boxscast: 'src/index.ts' },
		format: 'iife',
		platform: 'browser',
		target: 'es2022',
		dts: false,
		outDir: resolve(root, local ? 'dist/extension-local' : 'dist/extension'),
		deps: {
			onlyBundle: ['void'],
			alwaysBundle: [/^void\//, /^@boxscast\/shared\//],
		},
		outputOptions: {
			entryFileNames: 'boxscast.js',
			codeSplitting: false,
			// Spicetify installs only the JS file, so keep notices in the bundle.
			banner:
				'/*!\n' +
				['LICENSE', 'node_modules/void/LICENSE']
					.map((file) => readFileSync(resolve(root, file), 'utf8').trim())
					.join('\n\n') +
				'\n*/',
		},
	},
})
