// Inspect the active version, not a newer inactive upload. Never log binding values.
import assert from 'node:assert/strict'
import { z } from 'zod'
import lock from '../../apps/backend/void.lock.json' with { type: 'json' }

const {
	CLOUDFLARE_API_TOKEN: token,
	CLOUDFLARE_ACCOUNT_ID: account,
	BOXSCAST_WEB_STAGE: stage,
	BOXSCAST_WEBSITE: site,
	ROOMS_NAMESPACE_ID: namespace,
} = process.env
assert(
	token && account && account === lock.resolved.account_id,
	'Check Cloudflare credentials and deployment account'
)
const [app, phase] = process.argv.slice(2)
const expectedVersion = process.argv.at(4)
assert(phase === 'before' || phase === 'after')
assert(app === 'web' || app === 'backend')
const backend = app === 'backend'
if (backend && phase === 'after') {
	assert(site === 'start' || site === 'v1', 'Set the expected backend routing')
}
if (!backend) assert(stage === 'staging' || stage === 'production')
const name = backend
	? 'boxscast-ext'
	: stage === 'staging'
		? 'boxscast-web-staging'
		: 'boxscast-web'

const script = 'scripts/' + name + '/'
async function read(path: string) {
	const response = await fetch(
		'https://api.cloudflare.com/client/v4/accounts/' +
			account +
			'/workers/' +
			path,
		{
			headers: { Authorization: 'Bearer ' + token },
			redirect: 'error',
			signal: AbortSignal.timeout(15000),
		}
	)
	assert(response.ok, 'Failed to inspect ' + name + ' ' + path)
	return z
		.object({ success: z.literal(true), result: z.unknown() })
		.parse(await response.json()).result
}

const { deployments } = z
	.object({
		deployments: z
			.array(
				z.object({
					versions: z.array(
						z.object({ version_id: z.uuid(), percentage: z.number() })
					),
				})
			)
			.min(1),
	})
	.parse(await read(script + 'deployments'))
const { versions } = deployments[0]
assert(
	versions.length === 1 && versions[0].percentage === 100,
	'Resolve the split deployment first'
)
const version = versions[0].version_id
process.stdout.write(phase + ' ' + name + ' version ' + version + '\n')
// During recovery the operator knows the exact version from the release record.
if (expectedVersion !== undefined) {
	assert.equal(
		version,
		z.uuid().parse(expectedVersion),
		'Unexpected active version'
	)
}

const { resources } = z
	.object({
		resources: z.object({
			bindings: z.array(
				z.object({
					type: z.string(),
					name: z.string(),
					class_name: z.string().optional(),
					namespace_id: z.string().optional(),
					service: z.string().optional(),
				})
			),
		}),
	})
	.parse(await read(script + 'versions/' + version))
const { bindings } = resources
const { schedules } = z
	.object({ schedules: z.array(z.object({ cron: z.string() })) })
	.parse(await read(script + 'schedules'))
assert.deepEqual(schedules, backend ? [{ cron: '*/15 * * * *' }] : [])
const visibility = z
	.object({ enabled: z.boolean(), previews_enabled: z.boolean() })
	.parse(await read(script + 'subdomain'))
assert.equal(visibility.enabled, backend)
assert.equal(visibility.previews_enabled, backend)
if (backend) {
	assert(
		namespace && /^[a-f0-9]{32}$/i.test(namespace),
		'Set the existing room namespace ID'
	)
	const room = bindings.find((b) => b.name === 'RoomsIdWs')
	assert(
		room?.type === 'durable_object_namespace' &&
			room.class_name === 'RoomsIdWs' &&
			room.namespace_id === namespace,
		'Unexpected room namespace'
	)
	assert(
		bindings.some(
			(b) => b.name === 'BOXSCAST_RECOVERY_KEY_V1' && b.type === 'secret_text'
		),
		'Missing recovery secret'
	)
	for (const limit of lock.resolved.ratelimits) {
		assert(
			bindings.some(
				(b) =>
					b.name === limit.name &&
					b.type === 'ratelimit' &&
					b.namespace_id === limit.namespace_id
			),
			'Unexpected rate limit ' + limit.name
		)
	}
	const website = bindings.find((b) => b.name === 'WEBSITE')
	if (website) {
		assert(website.type === 'service' && website.service === 'boxscast-web')
	}
	if (phase === 'after') assert.equal(Boolean(website), site === 'start')
} else {
	assert(
		!bindings.some(
			(b) =>
				b.type === 'secret_text' ||
				b.name === 'BOXSCAST_RECOVERY_KEY_V1' ||
				b.type === 'durable_object_namespace'
		),
		'Unexpected private website binding'
	)
	// workers.dev visibility is independent of zone routes and custom domains.
	const routes = await read(
		'services/' + name + '/environments/production/routes?show_zonename=true'
	)
	assert.deepEqual(routes, [], 'Unexpected public website route')
	const domains = await read('domains?service=' + name)
	assert.deepEqual(domains, [], 'Unexpected public website domain')
}
