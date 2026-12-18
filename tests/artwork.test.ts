import { expect, it } from 'vite-plus/test'
import { artworkId } from '../extension/artwork'
import { playback } from '../shared/protocol'
import { coverPalette, channels } from '../src/components/overlay/palette'
import { accentColors, lightSwatch } from '../src/components/overlay/accents'

const id = 'ab67616d0000b273b46f74097655d7f353caab14'
it('extracts only Spotify cover IDs, including album fallbacks', () => {
	expect(artworkId({ metadata: { image_url: 'spotify:image:' + id } })).toBe(id)
	expect(
		artworkId({
			metadata: { image_url: 'file:///private/cover.jpg' },
			album: { images: [{ url: 'https://i.scdn.co/image/' + id }] },
		})
	).toBe(id)
	expect(
		artworkId({ images: [{ url: 'https://other.example/image/' + id }] })
	).toBeUndefined()
	expect(
		playback.shape.track
			.unwrap()
			.shape.artworkId.safeParse('https://other.example/').success
	).toBe(false)
})
it('groups close cover colors and ignores transparent pixels', () => {
	const pixels = new Uint8ClampedArray([
		200, 30, 20, 255, 202, 28, 20, 255, 20, 10, 240, 255, 20, 10, 240, 0,
	])
	expect(channels(coverPalette(pixels)[0]).join(' ')).toBe('201 29 20')
	expect(coverPalette(pixels)).toEqual(['#c91d14', '#140af0'])
})

it('keeps a legible ink and paper pair for extreme accents', () => {
	for (const color of ['#000000', '#ffffff', '#ffff00', '#0000ff', '#888888']) {
		const palette = accentColors(color)
		expect(lightSwatch(palette['--ink'])).toBe(false)
		expect(lightSwatch(palette['--paper'])).toBe(true)
		for (const tone of Object.values(palette)) {
			expect(tone).toMatch(/^#[0-9a-f]{6}$/)
		}
	}
})
