/// <reference types="node" />
// Optional local pixel comparison. Build first so the real CSS and font are available.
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
mkdirSync('dist', { recursive: true })
for (const [app, prefix, filename] of [
	['web', 'start/assets', 'overlay-themes.png'],
	['backend', 'assets', 'overlay-themes-v1.png'],
]) {
	const assets = resolve('apps', app, 'dist/client', prefix)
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
	const output = resolve('dist', filename)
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
		if (app === 'web' && process.argv.includes('--update')) {
			writeFileSync(baseline, actual)
		}
		if (!actual.equals(readFileSync(baseline))) {
			throw new Error(
				'Overlay rendering changed. Compare ' + output + ' with ' + baseline
			)
		}
		process.stdout.write(
			app + ': ' + themes.length + ' overlay theme checks passed\n'
		)
	} finally {
		rmSync(temp, { recursive: true, force: true })
	}
}
