import { defineHandler } from 'void'
import { getRoom } from 'void/ws/server'
import { allowedOrigin, digest, token } from '../../server/credentials'

export const POST = defineHandler(async (c) => {
	if (!allowedOrigin(c.req.raw)) return c.text('Forbidden', 403)
	const origin = c.req.header('Origin')
	if (origin) c.header('Access-Control-Allow-Origin', origin)
	c.header('Cache-Control', 'no-store')
	c.header('Vary', 'Origin')
	const { success } = await c.env.SESSION_LIMIT.limit({
		key: c.req.header('CF-Connecting-IP') ?? 'local',
	})
	if (!success) return c.text('Try again later', 429)
	const id = crypto.randomUUID()
	const publisherToken = token()
	const viewerToken = token()
	const room = getRoom('/rooms/[id]', { params: { id } })
	await room.actions.initialize(
		await digest(publisherToken),
		await digest(viewerToken)
	)
	return c.json({ id, publisherToken, viewerToken }, 201)
})
