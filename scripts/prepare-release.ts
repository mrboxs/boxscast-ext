/// <reference types="node" />
// Build the same two files locally and in CI. Only the tag workflow publishes.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import pkg from '../package.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const tag = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(pkg.version) || tag !== 'v' + pkg.version) {
	throw new Error(
		'Expected a stable tag matching package.json: v' + pkg.version
	)
}
if (process.env.BOXSCAST_ORIGIN) {
	throw new Error('Unset BOXSCAST_ORIGIN to build the official release')
}

const entry = readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8')
	.split(/^## /m)
	.slice(1)
	.find((section) => section.split(/\s/, 1)[0] === pkg.version)
const notes = entry?.split('\n').slice(1).join('\n').trim()
if (!notes) throw new Error('Missing changelog entry for ' + tag)

execFileSync('vp', ['run', 'build:extension'], { cwd: root, stdio: 'inherit' })
execFileSync('vp', ['run', 'test:bundle'], { cwd: root, stdio: 'inherit' })

const directory = resolve(root, 'dist/extension')
const digest = createHash('sha256')
	.update(readFileSync(directory + '/boxscast.js'))
	.digest('hex')
writeFileSync(directory + '/boxscast.js.sha256', digest + '  boxscast.js\n')

const repo = 'https://github.com/mrboxs/boxscast-ext'
const download = repo + '/releases/download/' + tag
writeFileSync(
	directory + '/release-notes.md',
	`[Download boxscast.js](${download}/boxscast.js) · [SHA-256](${download}/boxscast.js.sha256) · [Installation guide](${repo}/blob/${tag}/README.md#install)\n\n${notes}\n`
)
