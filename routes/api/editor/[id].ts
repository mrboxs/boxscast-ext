import { defineHandler } from 'void'
import { getRoom } from 'void/ws/server'
import { z } from 'zod'
import { digest } from '../../../server/credentials'
import { sessionSeconds } from '../../../server/pairing'

const command = z.union([
	z.strictObject({ action: z.literal('pair'), grant: z.string().length(72) }),
	z.strictObject({ action: z.enum(['ticket', 'copy', 'logout', 'revokeAll']) }),
	z.strictObject({ action: z.literal('reset'), confirm: z.literal(true) }),
])

export const POST = defineHandler(async (c) => {
	c.header('Cache-Control', 'no-store')
	const url = new URL(c.req.url)
	const id = c.req.param('id') ?? ''
	if (
		!z.uuid().safeParse(id).success ||
		c.req.header('Origin') !== url.origin ||
		(url.protocol !== 'https:' &&
			!['127.0.0.1', 'localhost'].includes(url.hostname))
	) {
		return c.text('Forbidden', 403)
	}
	const limit = await c.env.SOCKET_LIMIT.limit({
		key: 'editor:' + (c.req.header('CF-Connecting-IP') ?? 'local'),
	})
	if (!limit.success) return c.text('Try again later', 429)
	const parsed = command.safeParse(await c.req.json().catch(() => null))
	if (!parsed.success) return c.text('Invalid request', 400)
	const input = parsed.data
	const path = '/api/editor/' + id
	const cookie = c.req
		.header('Cookie')
		?.split(';')
		.map((s) => s.trim())
		.find((s) => s.startsWith('bc_editor='))
		?.slice(10)
	function setCookie(value: string) {
		c.header(
			'Set-Cookie',
			'bc_editor=' +
				value +
				'; Path=' +
				path +
				'; HttpOnly; SameSite=Strict; Max-Age=' +
				(value ? sessionSeconds : 0) +
				(url.protocol === 'https:' ? '; Secure' : '')
		)
	}
	const hash = cookie?.length === 72 ? await digest(cookie) : ''
	const actions = getRoom('/rooms/[id]', { params: { id } }).actions
	if (input.action === 'pair') {
		const session = await actions.pair(await digest(input.grant), hash)
		if (!session) return c.text('Invalid grant', 401)
		if (typeof session === 'string') setCookie(session)
		return c.json({ ok: true })
	}
	if (!hash) return c.text('Pair again', 401)
	if (input.action === 'ticket') {
		const ticket = await actions.editorTicket(hash)
		if (ticket === 'busy') return c.text('Try again later', 429)
		return ticket ? c.json({ ticket }) : c.text('Pair again', 401)
	}
	if (input.action === 'copy') {
		const value = await actions.copyViewer(hash)
		return value
			? c.json({ url: url.origin + '/overlay/' + id + '#' + value })
			: c.text('URL unavailable', 409)
	}
	if (input.action === 'reset') {
		const result = await actions.resetViewer(hash)
		if (result === 'cooldown') return c.text('Try again later', 429)
		if (result === 'unavailable') return c.text('URL unavailable', 503)
		if (result !== 'ok') return c.text('Pair again', 401)
		return c.json({ ok: true })
	}
	const revoked = await actions.logout(hash, input.action === 'revokeAll')
	setCookie('')
	return revoked ? c.json({ ok: true }) : c.text('Pair again', 401)
})
