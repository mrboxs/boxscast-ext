import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { localServer } from '../local-origin.ts'
import { deployed, origins, read, release } from './website.ts'

const probe = process.argv[2]
const target = probe === 'staging-v1' ? 'staging' : probe
assert(
	target === 'staging' ||
		target === 'preview' ||
		target === 'public' ||
		target === 'local'
)
const origin = target === 'local' ? localServer().origin : origins[target]
const {
	BOXSCAST_WEBSITE: site,
	BOXSCAST_WEB_STAGE: stage,
	GITHUB_OUTPUT,
	GITHUB_SHA,
	WEB_REVISION,
} = process.env
if (target === 'public') assert(site === 'v1' || site === 'start')
const start =
	probe === 'staging' ||
	probe === 'preview' ||
	((probe === 'public' || probe === 'local') && site === 'start')
// The backend job discovers the independently released website on preview.
// Its public check must then see that exact revision.
const expected =
	!start || target === 'local' || (target === 'preview' && !stage)
		? undefined
		: release.shape.revision.parse(
				target === 'public' && !stage ? WEB_REVISION : GITHUB_SHA
			)

async function smoke() {
	const home = await (await read(origin + '/', 'text/html')).text()
	assert.match(home, /<title>Boxscast · Now Playing<\/title>/)
	// The original production SPA catches unknown GETs. Only a website-only
	// promotion can still face it. Keep GET strict for every backend deployment.
	const legacy = target === 'public' && stage === 'production' && site === 'v1'
	const api = await fetch(origin + '/api/missing', {
		method: legacy ? 'POST' : 'GET',
		redirect: 'error',
		signal: AbortSignal.timeout(15000),
	})
	assert.equal(api.status, 404)
	assert(!api.headers.get('content-type')?.includes('html'))
	const prefix = start ? '/start/assets/' : '/assets/'
	for (const [suffix, type] of [
		['.js', 'text/javascript'],
		['.css', 'text/css'],
	]) {
		const asset = home
			.match(/(?:href|src)="(\/[^"]+)"/g)
			?.map((tag) => tag.split('"')[1])
			.find((path) => path.startsWith(prefix) && path.endsWith(suffix))
		assert(asset, 'Missing ' + prefix + suffix)
		await read(origin + asset, type)
	}
	if (!start) return
	const url = origin + '/start/check?probe=deploy'
	const response = await fetch(url, {
		method: 'POST',
		headers: { Origin: origin },
		body: 'Boxscast',
		redirect: 'error',
		signal: AbortSignal.timeout(15000),
	})
	assert.equal(response.status, 202)
	assert.equal(response.headers.get('x-request-url'), url)
	assert.equal(await response.text(), 'Boxscast')
	if (target !== 'local') return (await deployed(origin)).revision
}

// Only a healthy site serving a different, valid revision gets extra time
// to propagate. Keep the original retry budget for HTTP and contract failures.
const propagationDelays = [3, 6, 9, 12, 15, 15, 15, 15]
let failures = 0
for (;;) {
	let revision: string | undefined
	try {
		revision = await smoke()
	} catch (error) {
		failures++
		if (target === 'local' || failures === 5) throw error
		await delay(3000)
		continue
	}
	if (expected && revision !== expected) {
		const wait = propagationDelays.shift()
		const mismatch = `${target} expected ${expected}, received ${revision}`
		if (!wait) {
			throw new Error(
				mismatch +
					'. Check the active Worker and binding before retrying the smoke check.'
			)
		}
		console.warn(`${mismatch}. Rechecking in ${wait}s.`)
		await delay(wait * 1000)
		continue
	}
	if (revision && GITHUB_OUTPUT) {
		appendFileSync(GITHUB_OUTPUT, 'revision=' + revision + '\n')
	}
	process.stdout.write(origin + ' passed\n')
	break
}
