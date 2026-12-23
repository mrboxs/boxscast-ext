import { readFileSync } from 'node:fs'
import { z } from 'zod'

const counter = z.number().nonnegative()
const worker = z
	.array(
		z.object({
			sum: z.object({ requests: counter, errors: counter, cpuTimeUs: counter }),
		})
	)
	.max(1)
const account = z.object({
	workersInvocationsAdaptive: worker,
	website: worker,
})
const response = z.object({
	errors: z.tuple([]).nullable(),
	data: z.object({ viewer: z.object({ accounts: z.tuple([account]) }) }),
})

function workerUsage(input: unknown) {
	const report = response.safeParse(input)
	if (!report.success) {
		throw new Error(
			'Expected a complete BoxscastUsage response without GraphQL errors'
		)
	}
	const [result] = report.data.data.viewer.accounts
	return {
		'boxscast-ext': result.workersInvocationsAdaptive.at(0)?.sum,
		'boxscast-web': result.website.at(0)?.sum,
	}
}

export function compareUsage(before: unknown, after: unknown) {
	const baseline = workerUsage(before)
	const current = workerUsage(after)
	const rows = []
	for (const name of ['boxscast-ext', 'boxscast-web'] as const) {
		const previous = baseline[name]
		const next = current[name]
		for (const metric of ['requests', 'errors', 'cpuTimeUs'] as const) {
			rows.push({
				worker: name,
				metric,
				v1: previous?.[metric] ?? 'no sample',
				start: next?.[metric] ?? 'no sample',
				change: previous && next ? next[metric] - previous[metric] : 'n/a',
			})
		}
	}
	return rows
}

if (import.meta.main) {
	const [before, after] = process.argv.slice(2)
	if (!before || !after) {
		throw new Error('Usage: vpx scripts/ci/usage.ts v1.json start.json')
	}
	const load = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
	const rows = compareUsage(load(before), load(after))
	process.stdout.write('Worker\tMetric\tV1\tStart\tChange\n')
	for (const row of rows) {
		process.stdout.write(Object.values(row).join('\t') + '\n')
	}
}
