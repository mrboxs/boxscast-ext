import { expect, it } from 'vite-plus/test'
import {
	initialVinyl,
	vinylState,
} from '../apps/web/src/features/overlay/lib/vinyl-state'

function setup() {
	let state = initialVinyl
	const play = (target: string, playing = true) =>
		(state = vinylState(state, { type: 'playback', target, playing }))
	const load = (src: string) =>
		(state = vinylState(state, { type: 'loaded', target: src, cover: { src } }))
	const finish = () =>
		(state = vinylState(state, { type: 'finished', phase: state.phase }))
	play('a')
	expect(load('a').phase).toBe('intro')
	expect(finish().phase).toBe('extending')
	expect(finish().phase).toBe('playing')
	return { play, load, finish }
}

it('keeps a shared cover spinning and resumes without repeating the intro', () => {
	const { play, finish } = setup()
	expect(play('a').phase).toBe('playing')
	expect(play('a', false).phase).toBe('retracting')
	expect(finish().phase).toBe('paused')
	expect(play('a').phase).toBe('extending')
	expect(finish().phase).toBe('playing')
})

it('waits for both retraction and artwork and ignores a skipped cover', () => {
	const { play, load, finish } = setup()
	expect(play('b').phase).toBe('retracting')
	play('c')
	expect(finish()).toMatchObject({ phase: 'waiting', cover: { src: 'a' } })
	expect(load('b').phase).toBe('waiting')
	expect(load('c')).toMatchObject({
		phase: 'changing',
		previous: { src: 'a' },
		cover: { src: 'c' },
	})
	expect(finish().phase).toBe('extending')
	expect(finish().phase).toBe('playing')
})

it('holds cached artwork until retracted and respects a pause during the swap', () => {
	const { play, load, finish } = setup()
	play('b')
	expect(load('b')).toMatchObject({ phase: 'retracting', cover: { src: 'a' } })
	expect(finish().phase).toBe('changing')
	play('b', false)
	expect(finish()).toMatchObject({ phase: 'paused', cover: { src: 'b' } })
})

it('reverses a quick toggle without clearing the cover or restarting its intro', () => {
	const { play, finish } = setup()
	const cover = play('a', false).cover
	expect(play('a').phase).toBe('extending')
	expect(play('a', false).phase).toBe('retracting')
	expect(finish().phase).toBe('paused')
	const resumed = play('a')
	expect(resumed.cover).toBe(cover)
	expect(resumed.phase).toBe('extending')
	expect(finish().phase).toBe('playing')
})
