import { getCookie, setCookie } from '@tanstack/react-start/server'
import { env } from 'cloudflare:workers'
import { sessionResponses } from './responses'
import { getRoom } from './room-stub'
import { z } from 'zod'
import { digest } from './credentials'
import { sessionSeconds } from './pairing'

const command = z.union([
	z.strictObject({ action: z.literal('pair'), grant: z.string().length(72) }),
	z.strictObject({ action: z.enum(['ticket', 'copy', 'logout', 'revokeAll']) }),
	z.strictObject({ action: z.literal('reset'), confirm: z.literal(true) }),
])

export async function editRoom(request: Request, id: string) {
	const { text, json } = sessionResponses()
	const url = new URL(request.url)
	if (
		!z.uuid().safeParse(id).success ||
		request.headers.get('Origin') !== url.origin ||
		(url.protocol !== 'https:' &&
			!['127.0.0.1', 'localhost'].includes(url.hostname))
	) {
		return text('Forbidden', 403)
	}
	const limit = await env.SOCKET_LIMIT.limit({
		key: 'editor:' + (request.headers.get('CF-Connecting-IP') ?? 'local'),
	})
	if (!limit.success) return text('Try again later', 429)
	const parsed = command.safeParse(await request.json().catch(() => null))
	if (!parsed.success) return text('Invalid request', 400)
	const input = parsed.data
	const cookie = getCookie('bc_editor')
	function setSession(value: string) {
		setCookie('bc_editor', value, {
			path: '/api/editor/' + id,
			httpOnly: true,
			sameSite: 'strict',
			maxAge: value ? sessionSeconds : 0,
			secure: url.protocol === 'https:',
		})
	}
	const hash = cookie?.length === 72 ? await digest(cookie) : ''
	const actions = getRoom(id)
	if (input.action === 'pair') {
		const session = await actions.pair(await digest(input.grant), hash)
		if (!session) return text('Invalid grant', 401)
		if (typeof session === 'string') setSession(session)
		return json({ ok: true })
	}
	if (!hash) return text('Pair again', 401)
	if (input.action === 'ticket') {
		const ticket = await actions.editorTicket(hash)
		if (ticket === 'busy') return text('Try again later', 429)
		return ticket ? json({ ticket }) : text('Pair again', 401)
	}
	if (input.action === 'copy') {
		const value = await actions.copyViewer(hash)
		return value
			? json({ url: url.origin + '/overlay/' + id + '#' + value })
			: text('URL unavailable', 409)
	}
	if (input.action === 'reset') {
		const result = await actions.resetViewer(hash)
		if (result === 'cooldown') return text('Try again later', 429)
		if (result === 'unavailable') return text('URL unavailable', 503)
		if (result !== 'ok') return text('Pair again', 401)
		return json({ ok: true })
	}
	const revoked = await actions.logout(hash, input.action === 'revokeAll')
	setSession('')
	return revoked ? json({ ok: true }) : text('Pair again', 401)
}
