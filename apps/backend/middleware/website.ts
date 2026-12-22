import { defineMiddleware } from 'void'

// Only the isolated preview binds WEBSITE. V1 has no dependency on it.
declare module 'void' {
	interface CloudBindings {
		WEBSITE?: Fetcher
	}
}

export default defineMiddleware(async (c, next) => {
	const { path, method } = c.req
	const api = path === '/api' || path.startsWith('/api/')
	const rooms = path === '/rooms' || path.startsWith('/rooms/')
	// The V1 API accepts only POST. Keep browser navigations to reserved
	// paths out of the SPA fallback, including malformed room URLs.
	if (method === 'GET' || method === 'HEAD') {
		if (api || (rooms && !/^\/rooms\/[^/]+$/.test(path))) {
			return c.text('Not Found', 404)
		}
	}
	if (api || rooms || !c.env.WEBSITE) return next()
	// Open V1 tabs can still request lazy chunks. Exclude the SPA fallback.
	if (path.startsWith('/assets/')) {
		const asset = await c.env.ASSETS.fetch(c.req.raw)
		return asset.headers.get('content-type')?.startsWith('text/html')
			? c.text('Not Found', 404)
			: asset
	}
	let response: Response
	try {
		response = await c.env.WEBSITE.fetch(c.req.raw)
	} catch {
		response = c.text('Website unavailable', 503)
	}
	// Keep upstream failures out of the broadcast, including thrown bindings.
	if (
		response.status >= 500 &&
		(path === '/overlay' || path.startsWith('/overlay/'))
	) {
		return new Response(
			'<!doctype html><meta name="referrer" content="no-referrer">',
			{
				status: response.status,
				headers: {
					'Content-Type': 'text/html; charset=utf-8',
					'Cache-Control': 'no-store',
				},
			}
		)
	}
	return response
})
