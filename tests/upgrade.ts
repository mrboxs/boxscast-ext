/// <reference types="node" />
// Run with vp run test:upgrade [directory containing the M0 build].
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
	mkdtempDisposableSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { Miniflare, type WorkerOptions } from 'miniflare'
import { defaults } from '@boxscast/shared/appearance'
import { localServer } from '../scripts/local-origin'
import { localBackend, worker } from '../scripts/preview-worker'
import assets from '../scripts/ci/m0-assets.json' with { type: 'json' }
import { copyUrl } from './editor-client'
import { publish, seedLegacyProfile } from './publisher'
import { roomClient, spotifyOrigin } from './room-client'

// A clean checkout needs only Git history. Never run the old prepare hook
// against the current worktree or copy developer secrets into the baseline.
function buildBaseline(cwd: string) {
	const commit = '82962f9f0bcea13a92c8c17889d80fc6e95b357b'
	const archive = resolve(cwd, 'baseline.tar')
	execFileSync('git', ['archive', '--output', archive, commit])
	execFileSync('tar', ['-xf', archive], { cwd })
	const child = { cwd, stdio: 'inherit' } as const
	execFileSync(
		'bun',
		['install', '--frozen-lockfile', '--ignore-scripts'],
		child
	)
	execFileSync('vp', ['run', 'build'], child)
	return cwd
}

using temp = process.argv[2]
	? undefined
	: mkdtempDisposableSync(resolve(tmpdir(), 'boxscast-m0-'))
const directory = temp ? buildBaseline(temp.path) : resolve(process.argv[2])
const original = await worker('M0', directory)
// An archived release must contain the matching JS, CSS and fonts.
using retained = mkdtempDisposableSync(resolve(tmpdir(), 'boxscast-assets-'))
mkdirSync(resolve(retained.path, 'assets'))
for (const [file, digest] of Object.entries(assets)) {
	const bytes = readFileSync(resolve(directory, 'dist/client/assets', file))
	assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, file)
	writeFileSync(resolve(retained.path, 'assets', file), bytes)
}
const backend = await worker('backend')
// Reproduce the production asset retention step without contacting production.
assert(backend.assets)
backend.assets.directory = retained.path
const web = await worker('web')
assert.equal(backend.name, original.name)
assert.deepEqual(backend.exports, original.exports)
assert.deepEqual(backend.env, {
	...original.env,
	WEBSITE: { type: 'worker', worker: web.name },
})
assert.deepEqual(backend.triggers, original.triggers)
const released = execFileSync(
	'git',
	['show', '0a18920a644d9d94a4d98d494aed9ac7eb249f96:boxscast.js'],
	{ encoding: 'utf8' }
)
assert.equal(
	createHash('sha256').update(released).digest('hex'),
	'd56b50f0358c9d00d59cc0be91a52768eae51c365f6c7384d74dbc3e04bc8388'
)
const rebuilt = readFileSync('dist/extension/boxscast.js', 'utf8')
const { host, port, origin } = localServer()
const key = randomBytes(32).toString('hex')
const options = { host, port, cf: false, enableDevRegistry: false } as const
const baseline = localBackend(original, key)
const relocated = localBackend(backend, key)

// M0 predates the WEBSITE binding. Route only this combination through a
// test Worker, leaving the actual M0 service, storage and request URL intact.
const bridge: WorkerOptions = {
	config: {
		name: 'test-router',
		compatibilityDate: original.compatibilityDate,
		env: {
			API: { type: 'worker', worker: original.name },
			WEBSITE: { type: 'worker', worker: web.name },
		},
		manifest: {
			mainModule: 'index.js',
			modules: {
				'index.js': {
					type: 'esm',
					contents: `export default {
		fetch(request, env) {
			const path = new URL(request.url).pathname
			const service = path.startsWith('/api/') || path.startsWith('/rooms/') ? env.API : env.WEBSITE
			return service.fetch(request)
		}
	}`,
				},
			},
		},
	},
}

const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
const preview = new Miniflare({ ...options, workers: [baseline] })
const client = roomClient(origin, spotifyOrigin)
type Room = Awaited<ReturnType<typeof client.create>>

async function dashboard(profile: BrowserContext, room: Room, url?: string) {
	const page = await profile.newPage()
	const bookmark = origin + '/dashboard/' + room.id
	await page.goto(url ?? bookmark)
	await page.getByText('Spotify connected', { exact: true }).waitFor()
	assert(page.url() === bookmark, 'Dashboard bookmark changed')
	const source = origin + '/overlay/' + room.id + '#' + room.viewerToken
	assert(
		(await copyUrl(page, origin, room.id)) === source,
		'Original OBS URL changed'
	)
	return page
}

async function checkPlayback(
	page: Page,
	room: Room,
	title: string,
	theme: string
) {
	await page
		.getByRole('button', { name: theme, pressed: true, exact: true })
		.waitFor()
	const viewer = await browser.newPage({
		viewport: { width: 480, height: 120 },
	})
	await viewer.goto(origin + '/overlay/' + room.id + '#' + room.viewerToken)
	await viewer
		.locator('[data-theme="' + theme + '"]')
		.getByText(title, { exact: true })
		.waitFor()
	await viewer.close()
}

async function save(page: Page, theme: string) {
	await page.getByRole('button', { name: theme, exact: true }).click()
	await page.getByText('Saved', { exact: true }).waitFor()
}

async function legacyUpgrade() {
	const room = await client.create()
	const old = await client.join(room.id, room.publisherToken)
	assert.equal((await old.next()).type, 'ready')
	old.send({ type: 'pair', viewerToken: room.viewerToken })
	const grant = await old.next()
	assert(grant.type === 'pair.granted')
	const profile = await browser.newContext()
	const page = await dashboard(
		profile,
		room,
		origin + '/dashboard/' + room.id + '#' + grant.grant
	)
	old.send({
		type: 'playback',
		sequence: 1,
		track: {
			id: 'spotify:track:legacy',
			title: 'Legacy',
			artist: 'Boxscast',
			positionMs: 0,
			durationMs: 180000,
			playing: true,
			updatedAt: Date.now(),
			appearance: defaults,
		},
	})
	await save(page, 'Paper')
	await checkPlayback(page, room, 'Legacy', 'Paper')
	old.close()
	await page.close()

	// A legacy Spotify install may have older preferences than its paired dashboard.
	const spotify = await browser.newContext()
	await seedLegacyProfile(spotify, origin, room, defaults)
	for (const expected of [1, 0]) {
		const publisher = await publish(spotify, origin, rebuilt, 'Migrated')
		assert.equal(publisher.migrations, expected)
		const reopened = await dashboard(profile, room)
		await checkPlayback(reopened, room, 'Migrated', 'Paper')
		await reopened.close()
		await publisher.close()
	}
	await profile.close()
	await spotify.close()
	process.stdout.write(
		'Legacy playback, one migration and saved settings passed\n'
	)
}

try {
	await preview.ready
	const spotify = await browser.newContext()
	const editor = await browser.newContext({ reducedMotion: 'reduce' })
	// Force fresh HTML and assets on each visit without losing the original cookie.
	await editor.route('**/*', (route) => route.continue())
	let originalRoom: Room | undefined
	let theme = 'Album'
	async function visit(
		title: string,
		workers: Array<WorkerOptions>,
		start: boolean,
		nextTheme: string,
		bundle = released,
		pairAgain = false
	) {
		if (originalRoom) await preview.setOptions({ ...options, workers })
		const html = await (await fetch(origin + '/')).text()
		assert(
			html.includes(start ? '/start/assets/' : '"/assets/'),
			'Wrong website served'
		)
		const first = !originalRoom
		const publisher = await publish(spotify, origin, bundle, title, first)
		assert.equal(publisher.migrations, first ? 1 : 0)
		originalRoom ??= publisher.room
		assert(publisher.room.id === originalRoom.id, 'Extension switched rooms')
		const page = await dashboard(
			editor,
			originalRoom,
			first ? await publisher.pair() : undefined
		)
		await checkPlayback(page, originalRoom, title, theme)
		if (pairAgain) {
			const fresh = await browser.newContext()
			const paired = await dashboard(
				fresh,
				originalRoom,
				await publisher.pair()
			)
			await checkPlayback(paired, originalRoom, title, theme)
			await fresh.close()
		}
		await save(page, nextTheme)
		await checkPlayback(page, originalRoom, title, nextTheme)
		theme = nextTheme
		await page.close()
		await publisher.close()
		process.stdout.write(title + ' passed\n')
	}

	await visit('Released V1 on M0', [baseline], false, 'Paper')
	await visit(
		'Released V1 on Start and M0',
		[bridge, baseline, { config: web }],
		true,
		'Clear',
		released,
		true
	)
	await visit(
		'Released V1 on Start and relocated backend',
		[relocated, { config: web }],
		true,
		'Midnight'
	)
	await visit(
		'Rebuilt V1 on Start and relocated backend',
		[relocated, { config: web }],
		true,
		'Paper',
		rebuilt,
		true
	)
	for (const [file, digest] of Object.entries(assets)) {
		const response = await fetch(origin + '/assets/' + file)
		assert.equal(response.status, 200, file)
		assert.equal(
			createHash('sha256')
				.update(new Uint8Array(await response.arrayBuffer()))
				.digest('hex'),
			digest,
			file
		)
	}
	await legacyUpgrade()
	// Serve the original website on a separate binding while the current
	// backend still owns the room. Do not schedule the archived cron twice.
	const oldSite = {
		config: {
			...original,
			name: 'archived-website',
			env: {
				ASSETS: { type: 'assets' as const },
				// M0 validates its environment even when serving HTML.
				BOXSCAST_RECOVERY_KEY_V1: {
					type: 'text' as const,
					value: randomBytes(32).toString('hex'),
				},
			},
			triggers: [],
			exports: {},
		},
	}
	await visit(
		'Archived V1 website rollback',
		[localBackend(backend, key, oldSite.config.name), oldSite],
		false,
		'Clear'
	)
	await visit('M0 Worker rollback', [baseline], false, 'Album')
} catch (error) {
	// A Playwright navigation failure can include a private fragment.
	const message =
		error instanceof Error ? error.message : 'Unknown upgrade failure'
	throw new Error(
		message.replaceAll(/https?:\/\/\S+|[a-f0-9-]{72}/gi, '[redacted]')
	)
} finally {
	client.close()
	await browser.close()
	await preview.dispose()
}
