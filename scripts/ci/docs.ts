import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

// Include pending additions and deletions locally. Skip external links and code examples.
const files = new Set(
	execFileSync(
		'git',
		['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
		{ encoding: 'utf8' }
	)
		.split('\0')
		.filter((name) => name && existsSync(name))
)
for (const file of files) {
	if (!file.endsWith('.md')) continue
	const markdown = readFileSync(file, 'utf8').replace(/^```[^]*?^```/gm, '')
	for (const [, link] of markdown.matchAll(/\]\(([^\s)]+)\)/g)) {
		const [path] = link.split(/[?#]/)
		if (!path || /^(?:[a-z]+:|\/\/)/i.test(path)) continue
		const target = join(
			path.startsWith('/') ? '.' : dirname(file),
			decodeURIComponent(path)
		)
		if (
			files.has(target) ||
			[...files].some((name) => name.startsWith(target.replace(/\/?$/, '/')))
		) {
			continue
		}
		console.error(file + ' links to missing file ' + link)
		process.exitCode = 1
	}
}
