/// <reference types="node" />
// Interactive only. Exercise one real test room across independently deployed versions.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { origins } from '../scripts/ci/website'
import { copyUrl } from './editor-client'
import { roomClient, spotifyOrigin } from './room-client'

const origin = origins.staging
assert(process.stdin.isTTY, 'Use a private interactive terminal')
const [original, release] = process.argv.slice(2)
assert(
	original !== release &&
		[original, release].every((revision) => /^[a-f0-9]{40}$/.test(revision)),
	'Provide the full, distinct commit IDs of the initial and second website builds'
)
const phases = [
	['Pair on V1', undefined],
	['Bind the staging website', original],
	['Deploy another staging website revision', release],
	['Roll back the staging website', original],
	['Remove WEBSITE to serve V1', undefined],
	['Restore the recorded V1 Worker and assets', undefined],
	['Restore the staging binding', original],
] as const
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
const directory = mkdtempSync(join(tmpdir(), 'boxscast-obs-'))
const terminal = createInterface({
	input: process.stdin,
	output: process.stdout,
})
const client = roomClient(origin, spotifyOrigin)
// Probe the deployment from a fresh process. A lagging edge must not cost
// us the editor session or trigger another pairing attempt.
async function verifySite(revision: string | undefined) {
	for (;;) {
		try {
			await promisify(execFile)(
				'vpx',
				['scripts/ci/smoke.ts', revision ? 'staging' : 'staging-v1'],
				{
					env: {
						...process.env,
						BOXSCAST_WEB_STAGE: 'staging',
						GITHUB_SHA: revision,
						GITHUB_OUTPUT: undefined,
					},
				}
			)
			process.stdout.write('Verified ' + (revision ?? 'V1') + '\n')
			return
		} catch {
			const answer = await terminal.question(
				'Staging smoke failed. Check the deployment, then type retry or stop.\n'
			)
			if (answer.trim() !== 'retry') {
				throw new Error('Site verification stopped')
			}
		}
	}
}

let phase = 'initialization'
try {
	const editor = await browser.newPage()
	const viewer = await browser.newPage({
		viewport: { width: 480, height: 120 },
	})
	await verifySite(undefined)
	phase = 'create room'
	const room = await client.create()
	const bookmark = origin + '/dashboard/' + room.id
	const url = origin + '/overlay/' + room.id + '#' + room.viewerToken
	const source = join(directory, 'source.txt')
	writeFileSync(source, url, { mode: 0o600, flag: 'wx' })
	process.stdout.write('Private OBS source file: ' + source + '\n')
	let saved = ''
	for (const [index, [step, revision]] of phases.entries()) {
		phase = step
		if (index) {
			await terminal.question(step + '. Press Enter after verification.\n')
			await verifySite(revision)
		}
		phase = step + ' (publisher)'
		const publisher = await client.join(room.id, room.publisherToken, 2)
		const ready = await publisher.next()
		assert(ready.type === 'ready' && ready.role === 'publisher')
		assert.equal(ready.migration, index === 0)
		phase = step + ' (editor)'
		if (!index) {
			publisher.send({ type: 'migrate', viewerToken: room.viewerToken })
			assert.equal((await publisher.next()).type, 'migrated')
			publisher.send({ type: 'pair', viewerToken: room.viewerToken })
			const grant = await publisher.next()
			assert(grant.type === 'pair.granted')
			await editor.goto(bookmark + '#' + grant.grant)
		} else {
			await editor.goto('about:blank')
			await editor.goto(bookmark)
		}
		await editor.getByText('Spotify connected', { exact: true }).waitFor()
		assert(editor.url() === bookmark)
		phase = step + ' (saved appearance and URL)'
		if (saved) {
			await editor.getByRole('button', { name: saved, pressed: true }).waitFor()
		}
		assert((await copyUrl(editor, origin, room.id)) === url)
		saved = index % 2 ? 'Midnight' : 'Paper'
		await editor.getByRole('button', { name: saved, exact: true }).click()
		await editor.getByText('Saved', { exact: true }).waitFor()
		phase = step + ' (playback)'
		const title = 'Playback ' + (index + 1)
		await viewer.goto('about:blank')
		await viewer.goto(url)
		publisher.send({
			type: 'playback',
			sequence: 1,
			track: {
				id: 'spotify:track:fixture',
				title,
				artist: 'Boxscast',
				durationMs: 180000,
				positionMs: 30000,
				playing: true,
				updatedAt: Date.now(),
			},
		})
		await viewer
			.locator('[data-theme="' + saved + '"]')
			.getByText(title, { exact: true })
			.waitFor()
		process.stdout.write(step + ' passed. Refresh the original OBS source.\n')
		await terminal.question('Press Enter after confirming playback in OBS.\n')
		client.close()
	}
} catch (error) {
	// Report the failing check without URLs, cookies or request bodies.
	if (error instanceof Error) {
		const line = error.stack?.match(
			/(?:staging|room-client|website)\.ts:\d+:\d+/
		)?.[0]
		if (line) process.stderr.write('Failed at ' + line + '\n')
	}
	// Even assertion diffs and Playwright call logs can contain private URLs.
	throw new Error('Staging check failed during ' + phase)
} finally {
	client.close()
	terminal.close()
	rmSync(directory, { recursive: true, force: true })
	await browser.close()
}
