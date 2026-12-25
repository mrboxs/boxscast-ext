import { defineMiddleware } from 'void'

declare module 'void' {
	interface CloudBindings {
		WEBSITE: Fetcher
	}
}

export default defineMiddleware(async (c, next) => {
	const { path, method } = c.req
	if (import.meta.env.DEV && path.startsWith('/__void/')) return next()
	const api = path === '/api' || path.startsWith('/api/')
	const rooms = path === '/rooms' || path.startsWith('/rooms/')
	// The API accepts only POST. Keep reserved paths on the native Worker.
	if (method === 'GET' || method === 'HEAD') {
		if (api || (rooms && !/^\/rooms\/[^/]+$/.test(path))) {
			return c.text('Not Found', 404)
		}
	}
	if (api || rooms) return next()
	// Serve only retained, fingerprinted chunks for tabs opened before M12.
	if (path.startsWith('/assets/')) return c.env.ASSETS.fetch(c.req.raw)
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
