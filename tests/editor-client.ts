import type { Page } from 'playwright-core'
import assert from 'node:assert/strict'
import { z } from 'zod'

// Use the browser's cookie jar without putting a private link on the clipboard.
export async function copyUrl(dashboard: Page, origin: string, id: string) {
	const response = await dashboard.request.post(origin + '/api/editor/' + id, {
		headers: { Origin: origin },
		data: { action: 'copy' },
		maxRedirects: 0,
	})
	assert.equal(response.status(), 200)
	assert.equal(response.headers()['cache-control'], 'no-store')
	return z.object({ url: z.string() }).parse(await response.json()).url
}
