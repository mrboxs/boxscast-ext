import { expect, it } from 'vite-plus/test'
import { defaults, readAppearance, themes } from '../shared/appearance'
import { playback } from '../shared/protocol'

const appearance = playback.shape.track.unwrap().shape.appearance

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
		expect(readAppearance(JSON.stringify(value))).toEqual(defaults)
	}
	expect(readAppearance('{')).toEqual(defaults)
	expect(readAppearance(null)).toEqual(defaults)
})
