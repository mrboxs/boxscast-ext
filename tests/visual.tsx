/// <reference types="node" />
// Compare the compiled Start styles and fonts with the pinned V1 pixels.
import { execFileSync } from 'node:child_process'
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { NowPlaying } from '../apps/web/src/features/overlay/components/now-playing'
import { defaults, themes, illustrated } from '@boxscast/shared/appearance'

const sample =
	'data:image/svg+xml;base64,' +
	readFileSync('brand/web/record-cover.svg').toString('base64')
const cards = themes.map((theme) => (
	<div className="overlay" key={theme}>
		<NowPlaying
			cover={{
				src: sample,
				pixel: sample,
				colors: ['#201e45'],
				color: '32 30 69',
			}}
			track={{
				id: 'spotify:track:fixture',
				title: illustrated(theme) ? 'Midnight Lights' : 'Signal',
				artist: illustrated(theme) ? 'The Moonlit Hours' : 'Example Artist',
				durationMs: 180000,
				positionMs: 45000,
				// Keep the clock at 0:45 even when rendering a playing record.
				updatedAt: Number.MAX_SAFE_INTEGER,
				playing: illustrated(theme),
			}}
			appearance={{
				...defaults,
				theme,
				vinyl: illustrated(theme),
				accent: illustrated(theme) ? 'original' : '#78dfff',
			}}
		/>
	</div>
))
const baseline = 'tests/overlay-themes.png'
const start = resolve('dist/overlay-themes.png')

mkdirSync('dist', { recursive: true })
const prefix = 'start/assets'
const assets = resolve('apps/web/dist/client', prefix)
const styles = readdirSync(assets)
	.filter((file) => file.endsWith('.css'))
	.map((file) => readFileSync(join(assets, file), 'utf8'))
	.join('\n')
	.replaceAll('/' + prefix + '/', pathToFileURL(assets).href + '/')
if (!styles.includes('.now-playing')) {
	throw new Error('Run vp run build first')
}

const html =
	'<!doctype html><meta charset="utf-8"><style>' +
	styles +
	'.illustrated *{animation:none!important}</style>' +
	renderToStaticMarkup(<>{cards}</>)
const temp = mkdtempSync(join(tmpdir(), 'boxscast-'))
try {
	const page = join(temp, 'index.html')
	writeFileSync(page, html)
	rmSync(start, { force: true })
	execFileSync(
		process.env.CHROMIUM ?? 'chromium',
		[
			'--headless',
			'--disable-gpu',
			'--disable-background-networking',
			'--user-data-dir=' + temp,
			'--force-device-scale-factor=1',
			'--default-background-color=00000000',
			'--hide-scrollbars',
			'--window-size=480,' + themes.length * 120,
			'--virtual-time-budget=2000',
			'--screenshot=' + start,
			pathToFileURL(page).href,
		],
		{ stdio: 'pipe' }
	)
} finally {
	rmSync(temp, { recursive: true, force: true })
}
const actual = readFileSync(start)
if (actual.length === 0 || !actual.equals(readFileSync(baseline))) {
	throw new Error(
		'Overlay rendering changed. Compare ' + start + ' with ' + baseline
	)
}
process.stdout.write(
	'Start matched the V1 baseline for all ' + themes.length + ' themes\n'
)
