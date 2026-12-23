/// <reference types="node" />
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { request, type IncomingMessage } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { localServer } from '../scripts/local-origin'
import { roomClient, spotifyOrigin } from './room-client'

const { origin } = localServer()
const url = origin + '/'
const html = { Accept: 'text/html' }

async function checkStream() {
	const target = url + 'start/check?probe=stream'
	const post = request(target, {
		method: 'POST',
		headers: { Origin: origin, 'Content-Type': 'text/plain' },
		signal: AbortSignal.timeout(15000),
	})
	// A buffered proxy would deadlock waiting for the second half.
	const response = await new Promise<IncomingMessage>((resolve, reject) => {
		post.once('response', resolve).once('error', reject)
		post.write('Box')
	})
	assert.equal(response.statusCode, 202)
	assert.equal(response.headers['x-request-url'], target)
	assert.equal(response.headers['cache-control'], 'no-store')
	assert.match(response.headers['content-type'] ?? '', /^text\/plain/)
	response.setEncoding('utf8')
	let body = ''
	for await (const chunk of response) {
		assert(typeof chunk === 'string')
		body += chunk
		if (body === 'Box') post.end('scast')
	}
	assert.equal(body, 'Boxscast')
}

async function read(path: string, type: string) {
	const response = await fetch(origin + path, { headers: html })
	assert.equal(response.status, 200, path)
	assert(response.headers.get('content-type')?.startsWith(type), path)
	return response.text()
}

// Inspect the document before hydration, independently of the browser.
const home = await read('/', 'text/html')
assert.match(home, /<title>Boxscast · Now Playing<\/title>/)
assert.match(home, /name="referrer" content="no-referrer"/)
assert.match(home, /In Spotify, open Profile/)
for (const icon of ['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png']) {
	assert(home.includes('href="' + icon + '"'), icon)
	await read(icon, 'image/')
}
await read('/record-cover.svg', 'image/svg+xml')
assert(home.includes('href="/site.webmanifest"'))
assert.match(
	await read('/site.webmanifest', 'application/manifest+json'),
	/Boxscast/
)
const policy = await read('/privacy', 'text/html')
assert.match(policy, /<h1[^>]*>Boxscast privacy policy<\/h1>/)
assert.match(policy, /href="https:\/\/github.com\/mrboxs"/)
const notices = await read('/licenses', 'text/plain')
for (const title of [
	'Boxscast',
	'Inter',
	'Jersey 10',
	'Tailwind CSS',
	'tw-animate-css',
	'shadcn',
]) {
	assert(notices.includes(title + '\n\n'), title)
}
if (!home.includes('tanstack-start-dev-client-entry')) {
	// A tab opened before cutover can still request a V1 script.
	const script = readdirSync('apps/backend/dist/client/assets').find((file) =>
		file.endsWith('.js')
	)
	assert(script)
	await read('/assets/' + script, 'text/javascript')
	assert(notices.endsWith(origin + '/third-party-licenses.txt'))
	// A V1 fallback can return 200 with licenses for the wrong bundle.
	assert.match(
		await read('/third-party-licenses.txt', 'text/plain'),
		/@tanstack\/react-start -/
	)
}
await checkStream()
for (const path of [
	'/missing',
	'/assets/missing.js',
	'/start/assets/missing.js',
	'/api/missing',
	'/rooms',
]) {
	const response = await fetch(origin + path, { headers: html })
	assert.equal(response.status, 404, path)
	if (path === '/api/missing' || path === '/rooms') {
		assert.doesNotMatch(response.headers.get('content-type') ?? '', /html/)
	}
}

const client = roomClient(origin, spotifyOrigin)
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
try {
	const page = await browser.newPage({ colorScheme: 'light' })
	const failures: Array<string> = []
	const loaded = new Set<string>()
	let documents = 0
	page.on('pageerror', (error) => failures.push(error.message))
	page.on('console', (message) => {
		if (
			/hydration|hydrated|did not match|Storage blocked/i.test(message.text())
		) {
			failures.push(message.text())
		}
	})
	page.on('websocket', (socket) => {
		const { host, pathname } = new URL(socket.url())
		if (host !== new URL(origin).host || pathname !== '/__start_hmr') {
			failures.push(pathname)
		}
	})
	page.on('response', (response) => {
		const { origin: source, pathname } = new URL(response.url())
		if (
			source !== origin ||
			(!response.ok() && response.status() !== 304) ||
			pathname.startsWith('/api/')
		) {
			failures.push(response.status() + ' ' + pathname)
		}
		const type = response.request().resourceType()
		if (type === 'document') documents++
		loaded.add(type)
	})
	const ready = { waitUntil: 'networkidle', timeout: 60000 } as const
	await page.goto(url, ready)
	for (const kind of ['script', 'stylesheet', 'font', 'image']) {
		assert(loaded.has(kind), kind)
	}
	await page.keyboard.press('d')
	await page.locator('html.dark').waitFor()
	await page.reload(ready)
	await page.locator('html.dark').waitFor()
	assert.equal(await page.locator('h1 img:visible').count(), 1)

	const nav = page.getByRole('link', { name: 'Privacy policy' })
	await nav.click()
	await page.getByRole('heading', { name: 'Boxscast privacy policy' }).waitFor()
	await page.goBack()
	await nav.waitFor()
	await page.goForward()
	await page.waitForURL(origin + '/privacy')
	assert.equal(documents, 2, 'Privacy link or history reloaded the document')
	await page.reload(ready)
	assert.equal(await page.title(), 'Boxscast privacy policy')
	await page.goBack()
	await nav.waitFor()
	const before = documents
	await page.getByRole('link', { name: 'Preview themes' }).click()
	await page.getByText('Preview only', { exact: true }).waitFor()
	assert.equal(documents, before, 'Dashboard link reloaded the document')
	await page.getByText('Midnight Lights', { exact: true }).waitFor()
	await page.getByRole('button', { name: 'Pause sample' }).click()
	await page.getByRole('button', { name: 'Sticker', exact: true }).click()
	const preview = page.locator('.preview-stage [data-theme="Berry Pop"]')
	await preview.waitFor()
	assert.equal(await preview.getAttribute('data-playing'), 'false')
	await page.getByRole('button', { name: 'Play sample' }).click()
	await page.getByRole('button', { name: 'Pause sample' }).waitFor()
	assert.equal(await preview.getAttribute('data-playing'), 'true')
	await page.getByRole('button', { name: 'Restore defaults' }).click()
	await page.getByRole('button', { name: 'Album', pressed: true }).waitFor()
	await page.goBack()
	await page.getByRole('link', { name: 'Licenses' }).click()
	await page.waitForURL(origin + '/licenses')
	assert.equal(await page.evaluate(() => document.contentType), 'text/plain')
	await page.reload()
	assert(
		(await page.locator('body').innerText()).includes(
			'Bundled JavaScript licenses'
		)
	)

	// A broken OBS bookmark should stay transparent and silent.
	await page.goto(origin + '/overlay/' + crypto.randomUUID(), ready)
	await page.locator('.overlay').waitFor()
	assert.equal(await page.locator('body').innerText(), '')
	assert.equal(
		await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
		'rgba(0, 0, 0, 0)'
	)
	// While the next route loads, its fragment must never open a viewer socket.
	await page.route(
		'**/*',
		async (route) => {
			await delay(250)
			await route.continue()
		},
		{ times: 1 }
	)
	await page.evaluate(() => {
		history.pushState({}, '', '/dashboard/invalid#' + 'a'.repeat(72))
	})
	await page.getByText('Preview only', { exact: true }).waitFor()
	assert.deepEqual(failures, [])
	// Browser privacy settings can deny access to the storage object itself.
	await page.addInitScript(() => {
		Object.defineProperty(window, 'localStorage', {
			get() {
				throw new DOMException('Storage blocked', 'SecurityError')
			},
		})
	})
	await page.goto(url, ready)
	await page.locator('html.light').waitFor()
	await page.keyboard.press('d')
	await page.locator('html.dark').waitFor()
	assert.deepEqual(failures, [])

	const room = await client.create()
	const publisher = await client.join(room.id, room.publisherToken)
	assert.equal((await publisher.next()).type, 'ready')
	process.stdout.write(
		'Start SSR, navigation, assets, licenses, OBS, streaming and native room passed\n'
	)
} finally {
	client.close()
	await browser.close()
}
