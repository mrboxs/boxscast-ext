export type Cover = { src: string; color?: string }
type Phase =
	| 'waiting'
	| 'intro'
	| 'extending'
	| 'playing'
	| 'retracting'
	| 'paused'
	| 'changing'
type State = {
	phase: Phase
	target: string
	playing: boolean
	cover?: Cover
	previous?: Cover
	ready?: Cover
}
type Event =
	| { type: 'playback'; target: string; playing: boolean }
	| { type: 'loaded'; target: string; cover: Cover }
	| { type: 'finished'; phase: Phase }

export const initialVinyl: State = {
	phase: 'waiting',
	target: '',
	playing: false,
}

export function vinylState(state: State, event: Event): State {
	if (event.type === 'playback') {
		const ready = event.target === state.target ? state.ready : undefined
		state = { ...state, target: event.target, playing: event.playing, ready }
	} else if (event.type === 'loaded') {
		if (event.target !== state.target) return state
		state = { ...state, ready: event.cover }
	} else {
		if (event.phase !== state.phase) return state
		if (event.phase === 'extending') return { ...state, phase: 'playing' }
		state = { ...state, phase: 'paused', previous: undefined }
	}

	// Finish the visible cover movement before acting on the latest request.
	if (state.phase === 'intro' || state.phase === 'changing') return state
	const matching =
		state.cover &&
		(state.cover.src === state.target || state.cover.src === state.ready?.src)
	if (matching && state.playing) {
		return state.phase === 'playing' ? state : { ...state, phase: 'extending' }
	}
	if (
		state.phase === 'playing' ||
		state.phase === 'extending' ||
		state.phase === 'retracting'
	) {
		return { ...state, phase: 'retracting' }
	}
	if (matching) return { ...state, phase: 'paused' }
	if (!state.ready) return { ...state, phase: 'waiting' }
	return {
		...state,
		previous: state.cover,
		cover: state.ready,
		phase: state.cover ? 'changing' : 'intro',
	}
}
