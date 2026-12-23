import { findPackageJSON } from 'node:module'
import { dirname, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
export const brandDir = resolve(root, 'brand/web')

// CSS packages restrict exports. Resolve their directories from the workspace
// that owns these dependencies, regardless of Bun's hoisting layout.
export const licenseAliases = Object.fromEntries(
	[
		'@fontsource-variable/inter',
		'@fontsource/jersey-10',
		'tailwindcss',
		'tw-animate-css',
		'shadcn',
	].map((name) => {
		const manifest = findPackageJSON(
			name,
			resolve(root, 'apps/web/package.json')
		)
		if (!manifest) throw new Error('Missing website dependency ' + name)
		return ['@notices/' + name, dirname(manifest)]
	})
)
