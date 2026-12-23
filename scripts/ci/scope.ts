export function affected(files: Array<string>) {
	const apps = new Set<string>()
	for (const file of files) {
		// Privacy is bundled into both websites. The white mark ships in Spotify.
		if (file === 'PRIVACY.md' || file.startsWith('brand/logos/')) {
			apps.add('web')
			if (file === 'brand/logos/symbol-white.svg') apps.add('extension')
		} else if (file.endsWith('.md') || file.startsWith('docs/')) {
			continue
		} else if (
			/^(apps\/web|src|brand\/web)\//.test(file) ||
			/^tests\/(visual\.tsx|overlay-themes\.png|start\.ts|continuity\.ts|dashboard\.ts|overlay\.ts)$/.test(
				file
			)
		) {
			apps.add('web')
		} else if (file.startsWith('apps/backend/') || file === 'tests/rooms.ts') {
			apps.add('backend')
			if (
				/^apps\/backend\/(middleware\/|routes\/|index\.html$|(?:vite|void)\.config\.ts$)/.test(
					file
				)
			) {
				apps.add('web')
			}
		} else if (
			file.startsWith('apps/extension/') ||
			file === 'tests/bundle.ts'
		) {
			apps.add('extension')
		} else {
			// Shared code, tooling, lockfiles and unrecognized paths fail open to full CI.
			return { code: true, backend: true, web: true, extension: true }
		}
	}
	return {
		code: apps.size > 0,
		backend: apps.has('backend'),
		web: apps.has('web'),
		extension: apps.has('extension'),
	}
}
