import { expect, it } from 'vite-plus/test'
import { defaults, readAppearance, themes } from '@boxscast/shared/appearance'
import { overlayConfig } from '@boxscast/shared/config'
import { legacyTrack } from '@boxscast/shared/protocol'

const appearance = legacyTrack.shape.appearance

it('keeps old publishers compatible and restores local preferences', () => {
	expect(appearance.safeParse(undefined).success).toBe(true)
	for (const theme of themes) {
		const settings = {
			...defaults,
			theme,
			accent: '#AE69fc',
			hideAfter: 0,
			artwork: false,
		}
		const config = { schemaVersion: 1, appearance: settings }
		expect(overlayConfig.parse(config)).toEqual(config)
		expect(appearance.parse(settings)).toEqual(settings)
		expect(readAppearance(JSON.stringify(settings))).toEqual(settings)
	}
})

it('accepts pre-vinyl settings and persists a separate vinyl switch', () => {
	const legacy = {
		theme: 'Album',
		accent: null,
		artwork: false,
		progress: true,
		hideAfter: 5,
	}
	expect(readAppearance(JSON.stringify(legacy))).toEqual(legacy)
	expect(
		overlayConfig.parse({ schemaVersion: 1, appearance: legacy }).appearance
	).toEqual(legacy)
	const enabled = { ...legacy, vinyl: true }
	expect(
		overlayConfig.parse({ schemaVersion: 1, appearance: enabled }).appearance
	).toEqual(enabled)
})

it('rejects invalid options before rendering CSS or storing a snapshot', () => {
	for (const patch of [
		{ accent: 'original' },
		{ accent: 'url(https://example.org)' },
		{ theme: 'unknown' },
		{ hideAfter: -1 },
		{ artwork: null },
		{ vinyl: 1 },
		{ extra: 1 },
	]) {
		const value = { ...defaults, ...patch }
		expect(appearance.safeParse(value).success).toBe(false)
		expect(
			overlayConfig.safeParse({ schemaVersion: 1, appearance: value }).success
		).toBe(false)
		expect(readAppearance(JSON.stringify(value))).toBeUndefined()
	}
	expect(readAppearance('{')).toBeUndefined()
	expect(readAppearance(null)).toBeUndefined()
})

it('requires a complete version 1 document and rejects unknown fields', () => {
	for (const config of [
		{ schemaVersion: 1 },
		{ appearance: defaults },
		{ schemaVersion: 2, appearance: defaults },
		{ schemaVersion: 1, appearance: defaults, revision: 1 },
	]) {
		expect(overlayConfig.safeParse(config).success).toBe(false)
	}
})
