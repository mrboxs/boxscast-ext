import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { deployed, origins, read, release } from './website.ts'

const {
	BOXSCAST_WEB_STAGE: stage,
	BOXSCAST_WEBSITE: site,
	GITHUB_SHA: revision,
} = process.env
const output = 'apps/web/dist/client/start/assets/'
const directory = 'brand/web/start/'
const hash = (data: Uint8Array) =>
	createHash('sha256').update(data).digest('hex')
const current = release.parse({
	stage,
	revision,
	assets: Object.fromEntries(
		readdirSync(output).map((name) => [name, hash(readFileSync(output + name))])
	),
})
assert(Object.keys(current.assets).some((name) => name.endsWith('.js')))
mkdirSync(directory + 'assets', { recursive: true })
if (stage === 'production') {
	assert(site === 'start' || site === 'v1')
	if (site === 'v1') {
		// A stale routing variable must not drop chunks used by active Start tabs.
		const home = await read(origins.public + '/', 'text/html')
		assert.match(await home.text(), /src="\/assets\/[^"]+\.js"/)
	} else {
		const previous = await deployed(origins.public)
		for (const [name, digest] of Object.entries(previous.assets)) {
			if (current.assets[name]) {
				assert.equal(current.assets[name], digest, name)
				continue
			}
			const response = await read(origins.public + '/start/assets/' + name)
			const data = new Uint8Array(await response.arrayBuffer())
			assert.equal(hash(data), digest, name)
			writeFileSync(directory + 'assets/' + name, data, { flag: 'wx' })
		}
	}
}
// Void rebuilds the Worker at deploy time and copies this public directory.
writeFileSync(directory + 'release.json', JSON.stringify(current), {
	flag: 'wx',
})
