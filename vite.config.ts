import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, lazyPlugins } from 'vite-plus'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { voidPlugin } from 'void'
import { localServer } from './scripts/local-origin.ts'

const local = localServer()

const ignorePatterns = [
	'**/node_modules/**',
	'**/dist/**',
	'**/build/**',
	'**/coverage/**',
	'**/.vite/**',
]

const lintPlugins = [
	'typescript',
	'unicorn',
	'oxc',
	'react',
	'jsx-a11y',
	'import',
	'promise',
] as const

const lintJsPlugins = [
	{
		name: 'vite-plus',
		specifier: 'vite-plus/oxlint-plugin',
	},
]

// https://vite.dev/config/
export default defineConfig({
	publicDir: false,
	server: { host: local.host, port: local.port, strictPort: true },
	build: { license: { fileName: 'third-party-licenses.txt' } },
	pack: {
		define: {
			__BOXSCAST_ORIGIN__: JSON.stringify(
				process.env.BOXSCAST_ORIGIN === 'local'
					? local.origin
					: (process.env.BOXSCAST_ORIGIN ??
							'https://boxscast-ext.isntboxs.workers.dev')
			),
		},
		entry: { boxscast: 'extension/index.ts' },
		format: 'iife',
		platform: 'browser',
		target: 'es2022',
		dts: false,
		outDir: 'dist/extension',
		alias: {
			'react-dom/client': 'preact/compat/client',
			'react/jsx-runtime': 'preact/jsx-runtime',
			react: 'preact/compat',
		},
		inputOptions: {
			plugins: [
				{
					name: 'inline-extension-styles',
					load(id) {
						if (!id.endsWith('.css?raw')) return
						const file = id.slice(0, -4)
						this.addWatchFile(file)
						return { code: readFileSync(file, 'utf8'), moduleType: 'text' }
					},
				},
			],
			transform: { jsx: { importSource: 'preact' } },
		},
		deps: {
			onlyBundle: ['void', 'preact'],
			alwaysBundle: ['react', 'react-dom/client', /^void\//, /^preact(?:\/|$)/],
		},
		outputOptions: {
			entryFileNames: 'boxscast.js',
			codeSplitting: false,
			// Spicetify installs only the JS file, so keep notices in the bundle.
			banner:
				'/*!\n' +
				['LICENSE', 'node_modules/preact/LICENSE', 'node_modules/void/LICENSE']
					.map((file) =>
						readFileSync(resolve(import.meta.dirname, file), 'utf8').trim()
					)
					.join('\n\n') +
				'\n*/',
		},
	},
	staged: {
		'*': 'vp check --fix',
	},
	fmt: {
		ignorePatterns,
		endOfLine: 'lf',
		semi: false,
		singleQuote: true,
		useTabs: true,
		tabWidth: 2,
		trailingComma: 'es5',
		printWidth: 80,
		sortPackageJson: {
			sortScripts: true,
		},
	},
	lint: {
		plugins: [...lintPlugins],
		jsPlugins: lintJsPlugins,
		options: {
			typeAware: true,
			typeCheck: true,
		},
		env: { node: true, browser: true },
		categories: { correctness: 'error' },
		rules: {
			'vite-plus/prefer-vite-plus-imports': 'error',

			// React
			// Keep the JS plugin only for compiler checks not implemented natively.
			'react/exhaustive-deps': 'warn',
			'react/jsx-fragments': ['error', 'syntax'],
			'react/jsx-max-depth': ['warn', { max: 8 }],
			'react/jsx-no-useless-fragment': ['warn', { allowExpressions: true }],
			'react/no-array-index-key': 'warn',
			'react/no-unknown-property': 'error',
			'react/rules-of-hooks': 'error',
			'react/set-state-in-effect': 'warn',
			'react/unsupported-syntax': 'error',
			'react/only-export-components': [
				'warn',
				{
					allowConstantExport: true,
				},
			],

			// Accessibility
			'jsx-a11y/no-aria-hidden-on-focusable': 'error',
			'jsx-a11y/no-redundant-roles': 'error',

			// JavaScript
			'eslint/array-callback-return': 'error',
			'eslint/curly': ['error', 'multi-line'],
			'eslint/eqeqeq': ['error', 'always', { null: 'ignore' }],
			'eslint/no-array-constructor': 'error',
			'eslint/no-case-declarations': 'error',
			'eslint/no-console': ['warn', { allow: ['debug', 'warn', 'error'] }],
			'eslint/no-else-return': 'error',
			'eslint/no-empty-function': 'error',
			'eslint/no-fallthrough': 'error',
			'eslint/no-regex-spaces': 'error',
			'eslint/no-shadow': 'warn',
			'eslint/no-undef': 'error',
			'eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
			'eslint/no-var': 'error',
			'eslint/prefer-const': 'error',
			'eslint/prefer-object-spread': 'error',
			'eslint/prefer-rest-params': 'error',
			'eslint/prefer-spread': 'error',
			'eslint/yoda': 'warn',

			// Imports
			'import/first': 'error',
			'import/no-commonjs': 'error',
			'import/no-duplicates': 'error',

			// TypeScript
			'typescript/adjacent-overload-signatures': 'error',
			'typescript/array-type': [
				'error',
				{ default: 'generic', readonly: 'generic' },
			],
			'typescript/ban-ts-comment': [
				'error',
				{
					'ts-expect-error': 'allow-with-description',
					'ts-ignore': 'allow-with-description',
				},
			],
			'typescript/ban-tslint-comment': 'error',
			'typescript/class-literal-property-style': 'error',
			'typescript/consistent-generic-constructors': 'error',
			'typescript/consistent-indexed-object-style': ['error', 'record'],
			'typescript/consistent-type-assertions': 'error',
			'typescript/consistent-type-imports': [
				'error',
				{ prefer: 'type-imports' },
			],
			'typescript/dot-notation': 'error',
			'typescript/no-confusing-non-null-assertion': 'error',
			'typescript/no-deprecated': 'warn',
			'typescript/no-empty-object-type': 'error',
			'typescript/no-explicit-any': ['error', { ignoreRestArgs: true }],
			'typescript/no-inferrable-types': ['error', { ignoreParameters: true }],
			'typescript/no-misused-promises': 'error',
			'typescript/no-namespace': 'error',
			'typescript/no-require-imports': 'error',
			'typescript/no-unnecessary-condition': 'error',
			'typescript/no-unnecessary-type-assertion': 'error',
			'typescript/no-unnecessary-type-constraint': 'error',
			'typescript/no-unsafe-argument': 'error',
			'typescript/no-unsafe-assignment': 'error',
			'typescript/no-unsafe-call': 'error',
			'typescript/no-unsafe-enum-comparison': 'error',
			'typescript/no-unsafe-function-type': 'error',
			'typescript/no-unsafe-member-access': 'error',
			'typescript/no-unsafe-return': 'error',
			'typescript/non-nullable-type-assertion-style': 'error',
			'typescript/only-throw-error': 'error',
			'typescript/prefer-find': 'error',
			'typescript/prefer-for-of': 'warn',
			'typescript/prefer-function-type': 'error',
			'typescript/prefer-includes': 'error',
			'typescript/prefer-nullish-coalescing': 'error',
			'typescript/prefer-optional-chain': 'error',
			'typescript/prefer-promise-reject-errors': 'error',
			'typescript/prefer-regexp-exec': 'error',
			'typescript/prefer-string-starts-ends-with': 'error',
			'typescript/require-await': 'warn',
			'typescript/restrict-plus-operands': 'error',
			'typescript/switch-exhaustiveness-check': 'error',

			// Unicorn
			'unicorn/escape-case': 'warn',
			'unicorn/explicit-length-check': 'warn',
			'unicorn/no-array-reverse': 'warn',
			'unicorn/no-array-sort': 'warn',
			'unicorn/prefer-array-flat-map': 'error',
			'unicorn/switch-case-braces': ['error', 'avoid'],
			'unicorn/throw-new-error': 'error',
		},
	},
	devtools: false,
	plugins: lazyPlugins(() => [
		react(),
		babel({ presets: [reactCompilerPreset()] }),
		tailwindcss(),
		voidPlugin(),
	]),
	resolve: {
		alias: {
			'@': resolve(import.meta.dirname, './src'),
		},
	},
})
