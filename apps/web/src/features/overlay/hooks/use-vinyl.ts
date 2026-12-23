import { useLayoutEffect, useReducer } from 'react'
import { initialVinyl, vinylState, type Cover } from '../lib/vinyl-state'
import { coverUrl } from './use-cover'

export function useVinyl(
	artworkId: string | undefined,
	playing: boolean,
	cover?: Cover
) {
	const [state, dispatch] = useReducer(vinylState, initialVinyl)
	const target = coverUrl(artworkId)
	useLayoutEffect(() => {
		dispatch({ type: 'playback', target, playing })
	}, [target, playing])
	useLayoutEffect(() => {
		if (cover) dispatch({ type: 'loaded', target, cover })
	}, [target, cover])
	return { state, dispatch }
}
