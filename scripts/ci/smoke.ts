import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { localServer } from '../local-origin.ts'
import { deployed, origins, read } from './website.ts'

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
	if (target === 'local') return
	const { revision } = await deployed(origin)
	if (stage) assert.equal(revision, GITHUB_SHA)
	else if (target === 'public') assert.equal(revision, WEB_REVISION)
	if (GITHUB_OUTPUT) {
		appendFileSync(GITHUB_OUTPUT, 'revision=' + revision + '\n')
	}
}

for (let attempt = 1; ; attempt++) {
	try {
		await smoke()
		process.stdout.write(origin + ' passed\n')
		break
	} catch (error) {
		if (attempt === 5 || target === 'local') throw error
		await delay(3000)
	}
}
