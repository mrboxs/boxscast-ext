import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { affected } from './scope.ts'

const { APP, BASE, GITHUB_OUTPUT } = process.env
assert(GITHUB_OUTPUT)
function changes() {
	if (APP) {
		assert(APP === 'web' || APP === 'backend')
		return ['apps/' + APP + '/']
	}
	if (!BASE || /^0+$/.test(BASE)) return ['*']
	assert.match(BASE, /^[a-f0-9]{40}$/)
	// Check both sides of moves, including moves into docs. HEAD is the PR merge commit.
	return execFileSync(
		'git',
		['diff', '--name-only', '--no-renames', '-z', BASE, 'HEAD'],
		{
			encoding: 'utf8',
		}
	)
		.split('\0')
		.filter(Boolean)
}

const scope = affected(changes())
for (const [name, enabled] of Object.entries(scope)) {
	appendFileSync(GITHUB_OUTPUT, name + '=' + String(enabled) + '\n')
}
