import { useEffect, useState } from 'react'
import { sampleCover, channels } from './palette'

// Only the browser loads artwork. Workers have no document URL for this asset.
const fallback =
	typeof window === 'undefined'
		? ''
		: new URL('./record-cover.svg', import.meta.url).href

export function coverUrl(id?: string) {
	return id ? 'https://i.scdn.co/image/' + id : fallback
}

export type Artwork = {
	src: string
	pixel: string
	colors: Array<string>
	color: string
}

// The picker and the preview must use the same sample, even on a fast skip.
export function useCover(id?: string) {
	const target = coverUrl(id)
	const [loaded, setLoaded] = useState<{ target: string; cover: Artwork }>()
	useEffect(() => {
		const image = new Image()
		image.crossOrigin = 'anonymous'
		image.referrerPolicy = 'no-referrer'
		image.onload = () => {
			const { colors, pixel } = sampleCover(image)
			setLoaded({
				target,
				cover: {
					src: image.src,
					pixel,
					colors,
					color: channels(colors[0] ?? '#c1fa77').join(' '),
				},
			})
		}
		image.onerror = () => {
			image.onerror = null
			image.src = fallback
		}
		image.src = target
		return () => {
			image.onload = null
			image.onerror = null
		}
	}, [target])
	return loaded?.target === target ? loaded.cover : undefined
}
