import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import baseline from './m0-assets.json' with { type: 'json' }
import { deployed, origins, read, release } from './website.ts'

const {
	BOXSCAST_WEB_STAGE: stage,
	BOXSCAST_WEBSITE: site,
	GITHUB_SHA: revision,
} = process.env
const backend = process.argv[2] === 'backend'
const prefix = backend ? '/assets/' : '/start/assets/'
const output = (backend ? 'apps/backend' : 'apps/web') + '/dist/client' + prefix
const directory = 'brand/web' + prefix
const hash = (data: Uint8Array) =>
	createHash('sha256').update(data).digest('hex')
const assets = release.shape.assets.parse(
	Object.fromEntries(
		readdirSync(output).map((name) => [name, hash(readFileSync(output + name))])
	)
)
assert(Object.keys(assets).some((name) => name.endsWith('.js')))
mkdirSync(directory, { recursive: true })

async function retain(previous: Record<string, string>) {
	for (const [name, digest] of Object.entries(previous)) {
		if (assets[name]) {
			assert.equal(assets[name], digest, name)
			continue
		}
		const response = await read(origins.public + prefix + name)
		const data = new Uint8Array(await response.arrayBuffer())
		assert.equal(hash(data), digest, name)
		writeFileSync(directory + name, data, { flag: 'wx' })
	}
}

// Void rebuilds at deploy time and copies the public directory.
if (backend) {
	assert(site === 'start' || site === 'v1')
	const home = await (await read(origins.public + '/', 'text/html')).text()
	// The original Worker predates the manifest. Its M0 archive matches the live assets.
	const entry = /src="\/assets\/([^"]+\.js)"/.exec(home)?.[1]
	const previous = release.shape.assets.parse(
		entry && Object.hasOwn(baseline, entry)
			? baseline
			: await (
					await read(origins.public + prefix + 'v1.json', 'application/json')
				).json()
	)
	assert(Object.keys(previous).some((name) => name.endsWith('.js')))
	if (entry) {
		assert(previous[entry], 'V1 manifest does not match the live entry')
	}
	await retain(previous)
	// While Start is public, keep the last V1 generation that browsers actually loaded.
	writeFileSync(
		directory + 'v1.json',
		JSON.stringify(site === 'v1' ? assets : previous),
		{ flag: 'wx' }
	)
} else {
	const current = release.parse({ stage, revision, assets })
	if (stage === 'production') {
		assert(site === 'start' || site === 'v1')
		if (site === 'v1') {
			// A stale routing variable must not drop chunks used by active Start tabs.
			const home = await read(origins.public + '/', 'text/html')
			assert.match(await home.text(), /src="\/assets\/[^"]+\.js"/)
		} else {
			await retain((await deployed(origins.public)).assets)
		}
	}
	writeFileSync('brand/web/start/release.json', JSON.stringify(current), {
		flag: 'wx',
	})
}
