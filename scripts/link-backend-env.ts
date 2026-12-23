/// <reference types="node" />
import { symlinkSync } from 'node:fs'

// Void reads .env from its app directory, even outside Vite. The root file
// can be created after installation. Never replace a developer's own file.
try {
	symlinkSync(
		'../../.env',
		new URL('../apps/backend/.env', import.meta.url),
		'file'
	)
} catch (error) {
	if (!(error instanceof Error && 'code' in error)) throw error
	if (process.platform === 'win32' && error.code === 'EPERM') {
		console.warn(
			'Enable Windows Developer Mode and rerun vp install to link the backend .env, or set BOXSCAST_RECOVERY_KEY_V1 in your shell.'
		)
	} else if (error.code !== 'EEXIST') throw error
}
