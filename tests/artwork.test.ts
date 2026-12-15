import { expect, it } from 'vite-plus/test'
import { artworkId } from '../extension/artwork'
import { playback } from '../shared/protocol'
import { dominantColor } from '../src/components/overlay/palette'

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
	expect(dominantColor(pixels)).toBe('201 29 20')
})
