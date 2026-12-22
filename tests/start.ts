/// <reference types="node" />
import assert from 'node:assert/strict'
import { request, type IncomingMessage } from 'node:http'
import { chromium } from 'playwright-core'
import { localServer } from '../scripts/local-origin'
import { roomClient, spotifyOrigin } from './room-client'

const { origin } = localServer()
const url = origin + '/start/'
const html = { Accept: 'text/html' }

async function checkStream() {
	const target = url + 'check?probe=stream'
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

const documentResponse = await fetch(url, { headers: html })
assert.equal(documentResponse.status, 200)
assert.match(documentResponse.headers.get('content-type') ?? '', /^text\/html/)
assert.match(
	await documentResponse.text(),
	/<h1[^>]*>Boxscast Worker check<\/h1>/
)
await checkStream()
for (const path of [
	'/start/missing',
	'/start/assets/missing.js',
	'/api/missing',
	'/rooms',
]) {
	const response = await fetch(origin + path, { headers: html })
	assert.equal(response.status, 404, path)
	if (!path.startsWith('/start/')) {
		assert.doesNotMatch(response.headers.get('content-type') ?? '', /html/)
	}
}

const client = roomClient(origin, spotifyOrigin)
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
try {
	const room = await client.create()
	const publisher = await client.join(room.id, room.publisherToken)
	assert.equal((await publisher.next()).type, 'ready')
	const page = await browser.newPage()
	const failures: Array<string> = []
	const loaded = new Set<string>()
	page.on('pageerror', (error) => failures.push(error.message))
	page.on('response', (response) => {
		const { origin: source, pathname } = new URL(response.url())
		if (source !== origin || !response.ok()) failures.push(pathname)
		loaded.add(response.request().resourceType())
	})
	await page.goto(url, { timeout: 60000 })
	const button = page.getByRole('button', { name: 'Check connection' })
	await button.click()
	await page.getByText('Website Worker connected').waitFor()
	await page.evaluate(() => document.fonts.ready.then(() => undefined))
	for (const kind of ['script', 'stylesheet', 'font', 'image']) {
		assert(loaded.has(kind), kind)
	}
	assert.deepEqual(failures, [])
	process.stdout.write(
		'Start SSR, hydration, assets, streaming and native room passed\n'
	)
} finally {
	client.close()
	await browser.close()
}
