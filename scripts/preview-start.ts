/// <reference types="node" />
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { promisify } from 'node:util'
import { Miniflare } from 'miniflare'
import { localBackend, worker } from './preview-worker.ts'
import { localServer } from './local-origin.ts'

const [mode, app] = process.argv.slice(2)
const check = mode === '--check'
if (check) assert(app === 'web' || app === 'backend')
const backend = await worker('backend')
const web = app === 'backend' ? undefined : await worker('web')
const { host, port } = localServer()
const entry = localBackend(backend, randomBytes(32).toString('hex'), web?.name)
const preview = new Miniflare({
	host,
	port,
	cf: false,
	enableDevRegistry: false,
	workers: web ? [entry, { config: web }] : [entry],
})
process.stdout.write((await preview.ready).href + '\n')
if (check) {
	try {
		await promisify(execFile)('vpx', ['scripts/ci/smoke.ts', 'local'], {
			env: { ...process.env, BOXSCAST_WEBSITE: web ? 'start' : 'v1' },
		})
		const suites = web
			? ['start', 'continuity', 'dashboard', 'overlay']
			: ['rooms']
		for (const suite of process.argv.includes('--smoke-only') ? [] : suites) {
			// The event loop must remain free to serve requests while the suite runs.
			const { stdout } = await promisify(execFile)(
				'vpx',
				['tests/' + suite + '.ts'],
				{
					timeout: 180000,
				}
			)
			process.stdout.write(stdout)
		}
	} finally {
		await preview.dispose()
	}
}
