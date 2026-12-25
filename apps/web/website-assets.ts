/// <reference types="node" />
import { findPackageJSON } from 'node:module'
import { dirname, resolve } from 'node:path'

export const brandDir = resolve(import.meta.dirname, '../../brand/web')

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
		const manifest = findPackageJSON(name, import.meta.url)
		if (!manifest) throw new Error('Missing website dependency ' + name)
		return ['@notices/' + name, dirname(manifest)]
	})
)
