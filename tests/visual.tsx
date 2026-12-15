/// <reference types="node" />
// Optional local pixel comparison. Build first so the real CSS and font are available.
import { execFileSync } from 'node:child_process'
import {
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
import { NowPlaying } from '../src/components/overlay/NowPlaying'
import { defaults, themes } from '../shared/appearance'

const assets = resolve('dist/client/assets')
const styles = readdirSync(assets)
	.filter((file) => file.endsWith('.css'))
	.map((file) => readFileSync(join(assets, file), 'utf8'))
	.join('\n')
	.replaceAll('/assets/', pathToFileURL(assets).href + '/')
if (!styles.includes('.now-playing')) throw new Error('Run vp run build first')

const cards = themes.map((theme) => (
	<div className="overlay" key={theme}>
		<NowPlaying
			track={{
				id: 'spotify:track:fixture',
				title: 'Signal',
				artist: 'Example Artist',
				durationMs: 180000,
				positionMs: 45000,
				updatedAt: 0,
				playing: false,
				appearance: { ...defaults, theme, accent: '#78dfff' },
			}}
		/>
	</div>
))
const html =
	'<!doctype html><meta charset="utf-8"><style>' +
	styles +
	'</style>' +
	renderToStaticMarkup(<>{cards}</>)
const temp = mkdtempSync(join(tmpdir(), 'boxscast-'))
const baseline = 'tests/overlay-themes.png'
const output = resolve('dist/overlay-themes.png')
try {
	const page = join(temp, 'index.html')
	writeFileSync(page, html)
	rmSync(output, { force: true })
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
			'--screenshot=' + output,
			pathToFileURL(page).href,
		],
		{ stdio: 'pipe' }
	)
	const actual = readFileSync(output)
	if (process.argv.includes('--update')) writeFileSync(baseline, actual)
	if (!actual.equals(readFileSync(baseline))) {
		throw new Error(
			'Overlay rendering changed. Compare ' + output + ' with ' + baseline
		)
	}
	process.stdout.write('Overlay theme checks passed\n')
} finally {
	rmSync(temp, { recursive: true, force: true })
}
