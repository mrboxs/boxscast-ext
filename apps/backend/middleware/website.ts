import { defineMiddleware } from 'void'

// Only the isolated preview binds WEBSITE. V1 has no dependency on it.
declare module 'void' {
	interface CloudBindings {
		WEBSITE?: Fetcher
	}
}

export default defineMiddleware(async (c, next) => {
	const { path, method } = c.req
	// The V1 API accepts only POST. Keep browser navigations to reserved
	// paths out of the SPA fallback, including malformed room URLs.
	if (method === 'GET' || method === 'HEAD') {
		const api = path === '/api' || path.startsWith('/api/')
		const rooms = path === '/rooms' || path.startsWith('/rooms/')
		if (api || (rooms && !/^\/rooms\/[^/]+$/.test(path))) {
			return c.text('Not Found', 404)
		}
	}
	if (!path.startsWith('/start/') || !c.env.WEBSITE) return next()
	try {
		return await c.env.WEBSITE.fetch(c.req.raw)
	} catch {
		return c.text('Website unavailable', 503)
	}
})
