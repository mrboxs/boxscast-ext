// Prepare a fresh backend snapshot. No credentials, deployment or production lock.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { rehearsalTargets } from './rehearsal-targets.ts'
import native from '../../apps/backend/void.config.ts'

const [target, destination] = process.argv.slice(2)
assert(target === 'staging' || target === 'preview')
assert(destination, 'Provide a new directory outside the repository')
const root = realpathSync(import.meta.dirname + '/../..')
const dir = resolve(destination)
const parent = realpathSync(resolve(dir, '..'))
assert(parent !== root && !parent.startsWith(root + sep))
const git = (...args: Array<string>) =>
	execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const revision = git('rev-parse', 'HEAD')
git('diff', '--exit-code', revision, '--', 'apps/backend/void.config.ts')
mkdirSync(dir, { mode: 0o700 })
const archive = join(dir, 'snapshot.tar')
git(
	'archive',
	'--output',
	archive,
	revision,
	'--',
	'.',
	':(exclude)apps/backend/void.lock.json',
	':(exclude)apps/backend/void.config.ts'
)
execFileSync('tar', ['-xf', archive, '-C', dir])
rmSync(archive)

const selected = rehearsalTargets[target]
const config = {
	name: selected.name,
	workers_dev: true,
	preview_urls: false,
	routes: [],
	ratelimits: native.cloudflare.ratelimits.map((limit) => ({
		...limit,
		namespace_id: selected[limit.name],
	})),
}
writeFileSync(
	join(dir, 'apps/backend/void.config.ts'),
	`import { defineConfig } from 'void/config'
const site = process.env.BOXSCAST_WEBSITE
if (site !== 'start' && site !== 'v1') throw new Error('Select start or v1')
export default defineConfig({
	routing: ${JSON.stringify(native.routing)},
	worker: ${JSON.stringify(native.worker)},
	cloudflare: {
		...${JSON.stringify(config)},
		...(site === 'start' && {
			services: [{ binding: 'WEBSITE', service: '${selected.service}' }],
		}),
	},
})
`,
	{ flag: 'wx' }
)
process.stdout.write(config.name + ' prepared at ' + revision + '\n')
