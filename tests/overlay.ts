/// <reference types="node" />
// Exercise a real viewer with a disposable V1 publisher on the loopback Worker.
import assert from 'node:assert/strict'
import { chromium, type WebSocket } from 'playwright-core'
import { defaults } from '@boxscast/shared/appearance'
import { localServer } from '../scripts/local-origin'
import { roomClient, spotifyOrigin } from './room-client'

const { origin } = localServer()
const client = roomClient(origin, spotifyOrigin)
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})

try {
	const room = await client.create()
	const publisher = await client.join(room.id, room.publisherToken)
	assert.equal((await publisher.next()).type, 'ready')
	const url = origin + '/overlay/' + room.id
	const source = url + '#' + room.viewerToken
	const page = await browser.newPage({
		viewport: { width: 480, height: 120 },
		reducedMotion: 'reduce',
	})
	const frame = () => page.screenshot({ omitBackground: true })
	const blank = await frame()
	const sockets: Array<WebSocket> = []
	const errors: Array<string> = []
	page.on('pageerror', (error) => errors.push(error.message))
	page.on('websocket', (socket) => {
		if (new URL(socket.url()).pathname.startsWith('/rooms/')) {
			sockets.push(socket)
		}
	})
	page.on('request', (request) => {
		if (request.url().includes(room.viewerToken)) {
			errors.push('Token in request URL')
		}
	})
	await page.route('https://i.scdn.co/**', (route) => route.abort())
	async function transparent() {
		await page.locator('.overlay').waitFor()
		await page.locator('.overlay-transition').waitFor({ state: 'detached' })
		assert(
			(await frame()).equals(blank),
			'Expected a transparent 480 × 120 frame'
		)
	}

	await page.goto(url + '#invalid')
	await transparent()
	assert.equal(sockets.length, 0)
	await page.goto(source)
	const track = {
		id: 'spotify:track:test',
		title: 'Signal',
		artist: 'Boxscast',
		artworkId: 'a'.repeat(40),
		durationMs: 180000,
		positionMs: 45000,
		playing: true,
		updatedAt: Date.now(),
		appearance: { ...defaults, vinyl: true, hideAfter: 0 },
	}
	publisher.send({ type: 'playback', sequence: 1, track })
	const card = page.locator('.overlay [data-theme="Album"]')
	await card.locator('[data-phase="playing"] .vinyl-disc').waitFor()
	await card.locator('.sleeve img[src$="/record-cover.svg"]').waitFor()
	assert.deepEqual(await card.boundingBox(), {
		x: 0,
		y: 0,
		width: 480,
		height: 120,
	})
	assert.equal(sockets.length, 1)

	publisher.send({
		type: 'playback',
		sequence: 2,
		track: { ...track, playing: false, positionMs: 75000 },
	})
	await card.getByText('1:15', { exact: true }).waitFor()
	await page.reload()
	await card.getByText('1:45', { exact: true }).waitFor()
	assert(page.url() === source, 'Refresh lost the viewer fragment')
	assert.equal(sockets.length, 2)

	// Removing only the fragment must stop the live viewer without a page reload.
	const closed = sockets[1].waitForEvent('close')
	await page.evaluate(() => {
		location.hash = ''
	})
	await closed
	await transparent()
	await page.goto(source)
	await card.waitFor()
	assert.equal(sockets.length, 3)
	publisher.send({ type: 'rotate' })
	const rotated = await publisher.next()
	assert(rotated.type === 'rotated')
	await transparent()
	const rejected = page
		.waitForEvent('websocket', (socket) =>
			new URL(socket.url()).pathname.startsWith('/rooms/')
		)
		.then((socket) => socket.waitForEvent('close'))
	await page.reload()
	await rejected
	await transparent()
	await page.goto(url + '#' + rotated.viewerToken)
	await card.waitFor()
	assert.equal(sockets.length, 5)
	assert(
		sockets.every(
			(socket) =>
				socket.url() === origin.replace('http:', 'ws:') + '/rooms/' + room.id
		)
	)
	publisher.close()
	await transparent()
	assert.deepEqual(errors, [])
	process.stdout.write(
		'Viewer playback, fallback, refresh, token change and revocation passed.\n'
	)
} catch (error) {
	const message = error instanceof Error ? error.message : 'Viewer check failed'
	throw new Error(
		message.replaceAll(/https?:\/\/\S+|[a-f0-9-]{72}/gi, '[redacted]')
	)
} finally {
	client.close()
	await browser.close()
}
