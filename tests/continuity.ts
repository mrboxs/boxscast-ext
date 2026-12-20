/// <reference types="node" />
// Run against loopback with vpx tests/continuity.ts [--restart].
import assert from 'node:assert/strict'
import { createInterface } from 'node:readline/promises'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { z } from 'zod'
import { localServer } from '../scripts/local-origin'
import { roomClient, spotifyOrigin } from './room-client'

const { origin } = localServer()
const restart = process.argv.includes('--restart')
if (restart && !process.stdin.isTTY) {
	throw new Error('--restart needs an interactive terminal')
}
const viewport = { width: 1220, height: 840 }
const snapshot = { animations: 'disabled', fullPage: true } as const

async function checkSample(context: BrowserContext) {
	const sample = await context.newPage()
	let requests = 0
	sample.on('request', (request) => {
		if (new URL(request.url()).pathname.startsWith('/api/')) requests++
	})
	sample.on('websocket', (socket) => {
		if (new URL(socket.url()).pathname.startsWith('/rooms/')) requests++
	})
	await sample.goto(origin + '/dashboard')
	await sample.getByText('Preview only', { exact: true }).waitFor()
	await sample.getByText('Midnight Lights', { exact: true }).waitFor()
	await sample.screenshot({ ...snapshot, path: 'dist/dashboard-sample.png' })
	assert.equal(requests, 0, 'Sample dashboard contacted the room service')
	await sample.close()
}

// Use the browser's cookie jar without putting a private link on the clipboard.
async function copyUrl(dashboard: Page, id: string) {
	const response = await dashboard.request.post(origin + '/api/editor/' + id, {
		headers: { Origin: origin },
		data: { action: 'copy' },
		maxRedirects: 0,
	})
	assert.equal(response.status(), 200)
	assert.equal(response.headers()['cache-control'], 'no-store')
	return z.object({ url: z.string() }).parse(await response.json()).url
}

async function waitForRestart() {
	const terminal = createInterface({
		input: process.stdin,
		output: process.stdout,
	})
	try {
		await terminal.question(
			'Restart or replace the local Worker with the same data, key and port. Press Enter when ready.\n'
		)
	} finally {
		terminal.close()
	}
}

const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
try {
	const editor = await browser.newContext({
		viewport,
		colorScheme: 'light',
		reducedMotion: 'reduce',
	})
	await checkSample(editor)
	const client = roomClient(origin, spotifyOrigin)
	const room = await client.create()
	const bookmark = origin + '/dashboard/' + room.id
	const expectedUrl = origin + '/overlay/' + room.id + '#' + room.viewerToken
	let pairs = 0
	editor.on('request', (request) => {
		if (
			request.method() === 'POST' &&
			request.url() === origin + '/api/editor/' + room.id
		) {
			const body: unknown = request.postDataJSON()
			if (z.object({ action: z.literal('pair') }).safeParse(body).success) {
				pairs++
			}
		}
	})

	for (const visit of ['pair', 'reopen']) {
		const first = visit === 'pair'
		if (!first && restart) await waitForRestart()
		try {
			const publisher = await client.join(room.id, room.publisherToken, 2)
			const ready = await publisher.next()
			assert(ready.type === 'ready' && ready.role === 'publisher')
			assert.equal(ready.migration, first)
			const page = await editor.newPage()
			if (first) {
				publisher.send({ type: 'migrate', viewerToken: room.viewerToken })
				assert.equal((await publisher.next()).type, 'migrated')
				publisher.send({ type: 'pair', viewerToken: room.viewerToken })
				const event = await publisher.next()
				assert(event.type === 'pair.granted')
				await page.goto(bookmark + '#' + event.grant)
			} else {
				await page.goto(bookmark)
			}
			await page.getByText('Spotify connected', { exact: true }).waitFor()
			assert(page.url() === bookmark, 'Pairing fragment was not removed')
			assert.equal(pairs, 1, 'Expected exactly one pairing across both visits')
			if (first) {
				await page.getByRole('button', { name: 'Paper', exact: true }).click()
				await page.getByText('Saved', { exact: true }).waitFor()
			}
			await page.getByRole('button', { name: 'Paper', pressed: true }).waitFor()
			assert((await copyUrl(page, room.id)) === expectedUrl, 'OBS URL changed')
			if (first) {
				await page.screenshot({
					...snapshot,
					path: 'dist/dashboard-paired.png',
				})
			}

			// A fresh OBS source must work without the editor's cookie, even after restart.
			const viewer = await browser.newPage({
				viewport: { width: 480, height: 120 },
			})
			await viewer.goto(expectedUrl)
			const title = first ? 'Before restart' : 'After restart'
			publisher.send({
				type: 'playback',
				sequence: 1,
				track: {
					id: 'spotify:track:fixture',
					title,
					artist: 'Boxscast',
					durationMs: 180000,
					positionMs: 1000,
					playing: true,
					updatedAt: Date.now(),
				},
			})
			await viewer
				.locator('[data-theme="Paper"]')
				.getByText(title, { exact: true })
				.waitFor()
			await viewer.close()
			await page.close()
			process.stdout.write(
				first
					? 'Paired and saved. Viewer received playback.\n'
					: 'Original bookmark, saved theme and OBS URL passed.\n'
			)
		} finally {
			client.close()
		}
	}
} catch (error) {
	// Playwright call logs can contain navigation URLs with secret fragments.
	const message = error instanceof Error ? error.message : 'Unknown failure'
	throw new Error(
		message.replaceAll(/https?:\/\/\S+|[a-f0-9-]{72}/gi, '[redacted]')
	)
} finally {
	await browser.close()
}
