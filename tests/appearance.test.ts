import { expect, it } from 'vite-plus/test'
import { defaults, readAppearance, themes } from '../shared/appearance'
import { overlayConfig } from '../shared/config'
import { legacyTrack } from '../shared/protocol'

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

it('rejects invalid options before rendering CSS or storing a snapshot', () => {
	for (const patch of [
		{ accent: 'url(https://example.org)' },
		{ theme: 'unknown' },
		{ hideAfter: -1 },
		{ artwork: null },
		{ extra: 1 },
	]) {
		const value = { ...defaults, ...patch }
		expect(appearance.safeParse(value).success).toBe(false)
		expect(
			overlayConfig.safeParse({ schemaVersion: 1, appearance: value }).success
		).toBe(false)
		expect(readAppearance(JSON.stringify(value))).toEqual(defaults)
	}
	expect(readAppearance('{')).toEqual(defaults)
	expect(readAppearance(null)).toEqual(defaults)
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
