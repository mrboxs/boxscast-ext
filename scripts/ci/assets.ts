import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import baseline from './m0-assets.json' with { type: 'json' }
import { deployed, origins, read, release } from './website.ts'

const hash = (data: Uint8Array) =>
	createHash('sha256').update(data).digest('hex')

// Deploy rebuilds copy the public directory. Pin the bytes before copying
// so a missing file, unexpected HTML or hash collision blocks promotion.
async function retain(
	origin: string,
	prefix: string,
	directory: string,
	previous: Record<string, string>,
	current: Record<string, string> = {}
) {
	mkdirSync(directory, { recursive: true })
	for (const [name, digest] of Object.entries(previous)) {
		if (current[name]) {
			assert.equal(current[name], digest, name)
			continue
		}
		const response = await read(origin + prefix + name)
		const data = new Uint8Array(await response.arrayBuffer())
		assert.equal(hash(data), digest, name)
		writeFileSync(directory + name, data, { flag: 'wx' })
	}
}

if (process.argv[2] === 'backend') {
	// Only the last public V1 chunks are needed by already-open tabs.
	await retain(
		origins.public,
		'/assets/',
		'apps/backend/public/assets/',
		release.shape.assets.parse(baseline)
	)
} else {
	const { BOXSCAST_WEB_STAGE: stage, GITHUB_SHA: revision } = process.env
	const prefix = '/start/assets/'
	const output = 'apps/web/dist/client' + prefix
	const assets = Object.fromEntries(
		readdirSync(output).map((name) => [name, hash(readFileSync(output + name))])
	)
	const current = release.parse({ stage, revision, assets })
	assert(Object.keys(assets).some((name) => name.endsWith('.js')))
	if (stage === 'production') {
		let origin = origins.public
		if (process.env.REPAIR_BEHIND_V1 === 'true') {
			const home = await (await read(origins.public + '/', 'text/html')).text()
			const entry = /src="\/assets\/(index-[\w-]+\.js)"/.exec(home)?.[1]
			assert(
				entry && Object.hasOwn(baseline, entry),
				'Expected the archived V1 entry'
			)
			// Preview stays bound to Start during a V1 rollback.
			origin = origins.preview
		}
		await retain(
			origin,
			prefix,
			'brand/web' + prefix,
			(await deployed(origin)).assets,
			assets
		)
	}
	mkdirSync('brand/web/start', { recursive: true })
	writeFileSync('brand/web/start/release.json', JSON.stringify(current), {
		flag: 'wx',
	})
}
