/// <reference types="node" />
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { promisify } from 'node:util'
import { Miniflare } from 'miniflare'
import { localBackend, worker } from './preview-worker.ts'
import { localServer } from './local-origin.ts'

const [mode, app] = process.argv.slice(2)
const check = mode === '--check'
if (check) assert(app === 'web' || app === 'backend' || app === 'v1')
const backend = await worker('backend')
const web = !check || app === 'web' ? await worker('web') : undefined
const { host, port } = localServer()
const key = randomBytes(32).toString('hex')
const entry = localBackend(backend, key, web?.name)
const options = {
	host,
	port,
	cf: false,
	enableDevRegistry: false,
	workers: web ? [entry, { config: web }] : [entry],
} as const
const preview = new Miniflare(options)
process.stdout.write((await preview.ready).href + '\n')
if (mode === '--desktop') {
	// Keep one disposable room database and recovery key across routing changes.
	const terminal = createInterface({
		input: process.stdin,
		output: process.stdout,
	})
	try {
		assert(
			web && !backend.env?.WEBSITE,
			'Build the backend with V1 routing first'
		)
		process.stdout.write('Start is online. Enter v1, start, offline or quit.\n')
		for await (const line of terminal) {
			const command = line.trim()
			if (command === 'quit') break
			if (command === 'offline') {
				// Leave the website online but drop all publisher, viewer and editor sockets.
				await preview.setOptions({ ...options, workers: [{ config: web }] })
			} else if (command === 'v1') {
				await preview.setOptions({
					...options,
					workers: [localBackend(backend, key)],
				})
			} else if (command === 'start') {
				await preview.setOptions(options)
			} else {
				process.stdout.write('Enter v1, start, offline or quit.\n')
				continue
			}
			process.stdout.write('Desktop preview: ' + command + '\n')
		}
	} finally {
		terminal.close()
		await preview.dispose()
	}
}
if (check) {
	try {
		await promisify(execFile)('vpx', ['scripts/ci/smoke.ts', 'local'], {
			env: { ...process.env, BOXSCAST_WEBSITE: web ? 'start' : 'v1' },
		})
		const suites = web
			? ['start', 'continuity', 'dashboard', 'overlay']
			: [app === 'v1' ? 'continuity' : 'rooms']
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
