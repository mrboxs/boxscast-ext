import { useEffect, useLayoutEffect, useReducer } from 'react'
import { sampleCover } from './palette'
import { initialVinyl, vinylState } from './vinyl-state'

const fallback = new URL('./record-cover.svg', import.meta.url).href

export function useVinyl(artworkId: string | undefined, playing: boolean) {
	const [state, dispatch] = useReducer(vinylState, initialVinyl)
	const target = artworkId ? 'https://i.scdn.co/image/' + artworkId : fallback
	useLayoutEffect(() => {
		dispatch({
			type: 'playback',
			target,
			playing,
		})
	}, [target, playing])
	useEffect(() => {
		const image = new Image()
		image.crossOrigin = 'anonymous'
		image.referrerPolicy = 'no-referrer'
		image.onload = () =>
			dispatch({
				type: 'loaded',
				target,
				cover: { src: target, color: sampleCover(image) },
			})
		image.onerror = () =>
			dispatch({
				type: 'loaded',
				target,
				cover: { src: fallback, color: '134 96 206' },
			})
		image.src = target
		return () => {
			image.onload = image.onerror = null
		}
	}, [target])
	return { state, dispatch }
}
