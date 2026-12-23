import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vite-plus/test'
import { defaults, stickers, pixels } from '@boxscast/shared/appearance'
import { NowPlaying } from '../apps/web/src/features/overlay/components/now-playing'

const track = {
	id: 'spotify:track:test',
	title: 'An <example>',
	artist: 'Test artist',
	positionMs: 45000,
	durationMs: 180000,
	updatedAt: 0,
	playing: false,
}
const cover = {
	src: 'album.jpg',
	pixel: 'pixel.png',
	color: '23 44 66',
	colors: ['#172c42'],
}

it.each([...stickers, ...pixels])(
	'%s respects artwork, vinyl and progress independently while playing and paused',
	(theme) => {
		for (const playing of [true, false]) {
			for (let mask = 0; mask < 8; mask++) {
				const artwork = !!(mask & 1),
					vinyl = !!(mask & 2),
					progress = !!(mask & 4)
				const html = renderToStaticMarkup(
					<NowPlaying
						track={{ ...track, playing, updatedAt: Date.now() }}
						cover={cover}
						appearance={{
							...defaults,
							theme,
							artwork,
							vinyl,
							progress,
							accent: 'original',
						}}
					/>
				)
				expect(html).toContain('An &lt;example&gt;')
				expect(html).toContain('data-playing="' + playing + '"')
				expect(html.includes('class="record"')).toBe(vinyl)
				expect(html.includes('class="progress-meter"')).toBe(progress)
				expect(
					html.includes(
						'href="' +
							(stickers.some((s) => s === theme) ? cover.src : cover.pixel) +
							'"'
					)
				).toBe(artwork)
				if (vinyl) {
					expect(html).toContain(
						'class="record" style="opacity:' + (artwork && !playing ? 0 : 1)
					)
				}
			}
		}
	}
)

it('uses the album palette automatically, and keeps an explicit accent fixed', () => {
	function render(accent: string | null, colors: Array<string>) {
		return /--ink:#[0-9a-f]{6}/.exec(
			renderToStaticMarkup(
				<NowPlaying
					track={track}
					appearance={{ ...defaults, theme: 'Berry Pop', accent }}
					cover={{ ...cover, colors }}
				/>
			)
		)?.[0]
	}
	expect(render(null, ['#120123'])).toBe(render('#120123', ['#ffffff']))
	expect(render(null, ['#120123'])).not.toBe(render(null, ['#ffffff']))
	expect(render('original', ['#120123'])).toBeUndefined()
})
