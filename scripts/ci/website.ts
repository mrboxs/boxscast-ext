import assert from 'node:assert/strict'
import { z } from 'zod'

export const origins = {
	staging: 'https://boxscast-ext-staging.isntboxs.workers.dev',
	preview: 'https://boxscast-ext-preview.isntboxs.workers.dev',
	public: 'https://boxscast-ext.isntboxs.workers.dev',
}

// Track just one generation. A rollback build can retain the departing chunks too.
export const release = z.object({
	stage: z.enum(['staging', 'production']),
	revision: z.string().regex(/^[a-f0-9]{40}$/),
	assets: z.record(
		z.string().regex(/^[\w-]+-[\w-]{8}\.(?:js|css|woff2?|svg|png|webp)$/),
		z.string().regex(/^[a-f0-9]{64}$/)
	),
})

export async function read(url: string, type?: string) {
	const response = await fetch(url, {
		redirect: 'error',
		signal: AbortSignal.timeout(15000),
		headers: { 'Cache-Control': 'no-cache', Accept: type ?? '*/*' },
	})
	assert.equal(response.status, 200, url)
	if (type) assert(response.headers.get('content-type')?.startsWith(type), url)
	return response
}

export async function deployed(origin: string) {
	const response = await read(
		origin + '/start/release.json',
		'application/json'
	)
	const manifest = release.parse(await response.json())
	assert.equal(
		manifest.stage,
		origin === origins.staging ? 'staging' : 'production'
	)
	assert(Object.keys(manifest.assets).some((name) => name.endsWith('.js')))
	return manifest
}
