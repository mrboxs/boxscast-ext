/// <reference types="node" />
// Exercise the dashboard against the loopback Worker with disposable sessions.
import assert from 'node:assert/strict'
import { chromium, type Page } from 'playwright-core'
import { localServer } from '../scripts/local-origin'
import { roomClient, spotifyOrigin } from './room-client'

const { origin } = localServer()
const client = roomClient(origin, spotifyOrigin)
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})

function button(page: Page, name: string) {
	return page.getByRole('button', { name, exact: true })
}
function visible(page: Page, label: string) {
	return page.getByText(label, { exact: true }).first().waitFor()
}

async function dialog(page: Page, label: string, confirm: boolean) {
	await button(page, label).click()
	const prompt = page.getByRole('alertdialog')
	await prompt
		.getByRole('button', { name: confirm ? label : 'Cancel', exact: true })
		.click()
	await prompt.waitFor({ state: 'hidden' })
}

try {
	const room = await client.create()
	const publisher = await client.join(room.id, room.publisherToken, 2)
	assert.equal((await publisher.next()).type, 'ready')
	publisher.send({ type: 'migrate', viewerToken: room.viewerToken })
	assert.equal((await publisher.next()).type, 'migrated')
	const bookmark = origin + '/dashboard/' + room.id
	const api = '/api/editor/' + room.id
	const editor = await browser.newContext({ reducedMotion: 'reduce' })
	const first = await editor.newPage()
	const second = await editor.newPage()
	const other = await browser.newPage({ reducedMotion: 'reduce' })
	const errors: Array<string> = []
	for (const page of [first, second, other]) {
		page.on('pageerror', (error) => errors.push(error.message))
	}
	let pairs = 0
	let tickets = 0
	let resets = 0
	first.on('request', (request) => {
		if (request.url() !== origin + api) return
		const body: unknown = request.postDataJSON()
		if (!body || typeof body !== 'object' || !('action' in body)) return
		if (body.action === 'pair') pairs++
		if (body.action === 'ticket') tickets++
		if (body.action === 'reset') resets++
	})

	// Lose an in-flight edit before it reaches Void. All other frames use the real socket.
	let interrupt = false
	await first.routeWebSocket('**/rooms/*', (socket) => {
		const server = socket.connectToServer()
		socket.onMessage((message) => {
			if (
				interrupt &&
				typeof message === 'string' &&
				message.includes('"config.update"')
			) {
				interrupt = false
				void server.close({ code: 4000 })
				void socket.close({ code: 4000 })
			} else server.send(message)
		})
	})

	async function pair(page: Page) {
		publisher.send({ type: 'pair', viewerToken: room.viewerToken })
		const event = await publisher.next()
		assert(event.type === 'pair.granted')
		await page.goto(bookmark + '#' + event.grant)
		await visible(page, 'Spotify connected')
		assert(page.url() === bookmark)
		const cookie = (await page.context().cookies(origin + api)).find(
			(item) => item.name === 'bc_editor'
		)
		assert(
			cookie?.httpOnly && cookie.path === api && cookie.sameSite === 'Strict'
		)
		assert(cookie.expires > Date.now() / 1000)
	}

	await pair(first)
	await second.goto(bookmark)
	await visible(second, 'Spotify connected')
	await pair(other)
	await button(other, 'Sign out').click()
	await visible(other, 'Signed out')
	await other.goto('about:blank')
	await pair(other)
	publisher.close()
	await visible(first, 'Spotify offline')
	await visible(second, 'Spotify offline')

	async function interruptedSave(theme: string) {
		const before = tickets
		interrupt = true
		await button(first, theme).click()
		await visible(first, 'Connection interrupted')
		await button(first, 'Retry').waitFor()
		assert(tickets > before)
		await first
			.getByRole('button', { name: theme, pressed: true, exact: true })
			.waitFor()
	}

	await interruptedSave('Paper')
	await button(first, 'Retry').click()
	await visible(first, 'Saved')
	await second.getByRole('button', { name: 'Paper', pressed: true }).waitFor()
	await interruptedSave('Midnight')
	await button(second, 'Clear').click()
	await button(first, 'Use saved version').click()
	await first.getByRole('button', { name: 'Clear', pressed: true }).waitFor()
	await interruptedSave('Album')
	await button(second, 'Paper').click()
	await button(first, 'Use my changes').click()
	await visible(first, 'Saved')
	await second.getByRole('button', { name: 'Album', pressed: true }).waitFor()
	assert.equal(pairs, 1)
	process.stdout.write(
		'Offline publisher, reconnect, retry and both conflict choices passed.\n'
	)

	// A denied clipboard write can finish before the request for the URL fails.
	await second.evaluate(() => {
		Object.defineProperty(navigator, 'clipboard', {
			value: { write: () => Promise.reject(new Error('Permission denied')) },
		})
	})
	await second.route(origin + api, (route) => route.fulfill({ status: 503 }), {
		times: 1,
	})
	await button(second, 'Copy OBS URL').click()
	await visible(
		second,
		'Action failed. Check your connection and browser permissions.'
	)

	// Capture only in this browser context. Never write a viewer token to the OS clipboard.
	let copied = ''
	await first.exposeFunction('captureCopy', (value: string) => {
		copied = value
	})
	await first.evaluate(() => {
		if (!('captureCopy' in window)) throw new Error('Missing clipboard stub')
		Object.defineProperty(navigator, 'clipboard', {
			value: { writeText: window.captureCopy },
		})
	})
	async function copy() {
		copied = ''
		await button(first, 'Copy OBS URL').click()
		await visible(first, 'OBS URL copied.')
		assert(copied.startsWith(origin + '/overlay/' + room.id + '#'))
		return copied
	}
	const original = await copy()
	assert(original === origin + '/overlay/' + room.id + '#' + room.viewerToken)
	await dialog(first, 'Reset URL', false)
	assert.equal(resets, 0)
	await dialog(first, 'Reset URL', true)
	await visible(first, 'OBS URL changed. Copy the new URL into OBS.')
	assert.equal(resets, 1)
	await dialog(first, 'Reset URL', true)
	await visible(first, 'Wait a few seconds and try again.')
	assert.equal(resets, 2)
	assert((await copy()) !== original)
	await dialog(first, 'Sign out all browsers', false)
	await dialog(first, 'Sign out all browsers', true)
	await visible(first, 'Signed out')
	await visible(second, 'Your link or session expired')
	await visible(other, 'Your link or session expired')
	await second.reload()
	await visible(second, 'Your link or session expired')
	assert.equal(await button(second, 'Copy OBS URL').count(), 0)
	assert.deepEqual(errors, [])
	process.stdout.write(
		'OBS copy fallback, reset, cooldown and logout passed.\n'
	)
} catch (error) {
	const message =
		error instanceof Error ? error.message : 'Dashboard check failed'
	throw new Error(
		message.replaceAll(/https?:\/\/\S+|[a-f0-9-]{72}/gi, '[redacted]')
	)
} finally {
	client.close()
	await browser.close()
}
