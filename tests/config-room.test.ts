import { afterEach, expect, it, vi } from 'vite-plus/test'
import { createSync } from '../apps/web/src/features/dashboard/dashboard-sync'
import route from '../apps/backend/routes/rooms/[id].ws'
import { retentionMs } from '../apps/backend/server/retention'
import { digest, token } from '../apps/backend/server/credentials'
import { defaults, stickers, pixels } from '@boxscast/shared/appearance'
import {
	clientMessage,
	serverMessage,
	type ServerMessage,
} from '@boxscast/shared/protocol'

const schedule = vi.hoisted(() =>
	vi.fn<(id: string, at: number) => Promise<void>>()
)
vi.mock('void/ws/server', () => ({
	getRoom: () => ({ actions: { schedule } }),
}))

type Context = Parameters<NonNullable<typeof route.onMessage>>[0]
afterEach(() => {
	vi.useRealTimers()
	schedule.mockReset()
})

const edit = {
	type: 'config.update',
	requestId: 'edit',
	baseRevision: 0,
	config: { schemaVersion: 1, appearance: { ...defaults, theme: 'Paper' } },
}

// Exercise the real room hooks with isolated, serialized storage.
async function fixture() {
	const viewer = token()
	const publisher = token()
	const session = await digest(token())
	const records = new Map<string, unknown>([
		[
			'keys',
			{ viewer: await digest(viewer), publisher: await digest(publisher) },
		],
		['expiresAt', Date.now() + 61000],
		['editorSessions', [{ digest: session, expiresAt: Date.now() + 60000 }]],
	])
	let tail = Promise.resolve()
	const storage = {
		delete: (key: string) => Promise.resolve(records.delete(key)),
		deleteAll: () => Promise.resolve(records.clear()),
		get: vi.fn((key: string) =>
			Promise.resolve(structuredClone(records.get(key)))
		),
		put: vi.fn((key: string, value: unknown) => {
			records.set(key, structuredClone(value))
			return Promise.resolve()
		}),
		transaction<T>(run: (tx: unknown) => Promise<T>) {
			const result = tail.then(() => run(storage))
			tail = result.then(
				() => undefined,
				() => undefined
			)
			return result
		},
	}
	const clients = new Map<string, Context['connection']>()
	const room = {
		getConnections: () => clients.values(),
		getConnection: (id: string) => clients.get(id),
	}
	async function connect(credential: string, protocol?: 2) {
		const messages: Array<ServerMessage> = []
		const id = crypto.randomUUID()
		const close = vi.fn(() => {
			clients.delete(id)
		})
		const connection: Context['connection'] = {
			id,
			state: null,
			setState(state) {
				Object.assign(connection, { state: structuredClone(state) })
			},
			send: (event) => {
				messages.push(serverMessage.parse(event))
				return Promise.resolve()
			},
			close,
		}
		clients.set(connection.id, connection)
		const context = {
			room,
			connection,
			storage,
			params: { id: 'test' },
			request: new Request('https://example.test'),
			env: { BOXSCAST_RECOVERY_KEY_V1: 'ab'.repeat(32) },
		} as unknown as Context
		const send = (value: unknown) =>
			route.onMessage?.(context, clientMessage.parse(value))
		await route.onConnect?.(context)
		await send({ type: 'auth', token: credential, protocol })
		return {
			context,
			send,
			messages,
			close,
			disconnect: () => {
				close()
				return route.onClose?.(context)
			},
		}
	}
	const ticket = async (sessionDigest = session) => {
		const value: unknown = await route.actions?.editorTicket(
			{ storage } as unknown as Context,
			sessionDigest
		)
		if (typeof value !== 'string') throw new Error('Expected editor ticket')
		return value
	}
	return {
		expire: () =>
			route.actions?.expire(
				{ room, storage } as unknown as Context,
				Date.now()
			),
		session,
		records,
		storage,
		clients,
		connect,
		viewer,
		publisher,
		ticket,
		editor: async () => connect(await ticket(), 2),
	}
}

it('syncs illustrated themes and restores the original palette on reconnect', async () => {
	const f = await fixture()
	const editor = await f.editor()
	const viewer = await f.connect(f.viewer, 2)
	for (const [baseRevision, theme] of [...stickers, ...pixels].entries()) {
		const config = {
			schemaVersion: 1,
			appearance: { ...defaults, theme, accent: 'original', vinyl: true },
		}
		await editor.send({
			...edit,
			requestId: 'theme-' + baseRevision,
			baseRevision,
			config,
		})
		expect(viewer.messages.at(-1)).toMatchObject({
			type: 'config.updated',
			config,
		})
		const reopened = await f.connect(f.viewer, 2)
		expect(reopened.messages[1]).toMatchObject({
			type: 'config.snapshot',
			config,
		})
		await reopened.disconnect()
	}
	// A V1 dashboard only patches the theme and restores its draft on config.saved.
	const render = vi.fn<Parameters<typeof createSync>[1]>()
	const send = vi.fn<Parameters<typeof createSync>[0]>(() => true)
	const sync = createSync(send, render, vi.fn())
	for (const event of editor.messages) sync.message(event)
	sync.edit({ theme: 'Paper' })
	const before = editor.messages.length
	sync.retry()
	await editor.send(send.mock.calls[0][0])
	for (const event of editor.messages.slice(before)) sync.message(event)
	sync.dispose()
	const appearance = { theme: 'Paper', accent: null }
	expect(viewer.messages.at(-1)).toMatchObject({
		type: 'config.updated',
		config: { appearance },
	})
	expect(render.mock.lastCall?.[0]).toMatchObject({ appearance })
})

it('serializes competing writes, acknowledges only the winner and restores a saved default', async () => {
	const f = await fixture()
	const a = await f.editor()
	const b = await f.editor()
	const viewer = await f.connect(f.viewer, 2)
	expect(viewer.messages.map((m) => m.type)).toEqual([
		'ready',
		'config.snapshot',
		'playback',
	])
	expect(viewer.messages[1]).toMatchObject({
		revision: 0,
		updatedAt: null,
		config: { appearance: defaults },
	})
	expect(f.records.has('overlayConfig')).toBe(false)
	await Promise.all([
		a.send({ ...edit, config: { schemaVersion: 1, appearance: defaults } }),
		b.send({ ...edit, requestId: 'other' }),
	])
	expect(a.messages.at(-1)).toEqual({
		type: 'config.saved',
		requestId: 'edit',
		revision: 1,
	})
	expect(b.messages).toContainEqual(
		expect.objectContaining({
			type: 'config.conflict',
			requestId: 'other',
			revision: 1,
		})
	)
	expect(b.messages.some((m) => m.type === 'config.saved')).toBe(false)
	expect(viewer.messages.slice(3)).toEqual([
		expect.objectContaining({ type: 'config.updated', revision: 1 }),
	])
	await b.send({ ...edit, baseRevision: 1 })
	f.clients.clear()
	const restored = await f.connect(f.viewer, 2)
	expect(restored.messages[1]).toMatchObject({
		revision: 2,
		config: edit.config,
	})
	expect(restored.messages[2]).toEqual({ type: 'playback', track: null })
})

it('never acknowledges or broadcasts failed writes and refuses to overwrite unknown data', async () => {
	const f = await fixture()
	const editor = await f.editor()
	const viewer = await f.connect(f.viewer, 2)
	f.storage.put.mockRejectedValueOnce(new Error('write failed'))
	await editor.send(edit)
	expect(editor.messages.at(-1)).toEqual({
		type: 'config.error',
		requestId: 'edit',
	})
	expect(f.records.has('overlayConfig')).toBe(false)
	f.records.set('overlayConfig', { schemaVersion: 99 })
	await editor.send(edit)
	expect(f.records.get('overlayConfig')).toEqual({ schemaVersion: 99 })
	expect(viewer.messages).toHaveLength(3)
})

it('rejects ticket replay, unauthorized writes and revoked sessions', async () => {
	const f = await fixture()
	const [grant, other] = await Promise.all([f.ticket(), f.ticket()])
	const editor = await f.connect(grant, 2)
	expect(editor.messages[0]).toMatchObject({ role: 'editor' })
	expect((await f.connect(other, 2)).messages[0]).toMatchObject({
		role: 'editor',
	})
	expect((await f.connect(grant, 2)).close).toHaveBeenCalledWith(
		4401,
		'Invalid session'
	)
	for (const key of [f.publisher, f.viewer]) {
		const client = await f.connect(key, 2)
		await client.send(edit)
		expect(client.close).toHaveBeenCalledWith(4403, 'Forbidden')
	}
	f.records.delete('editorSessions')
	await editor.send(edit)
	expect(editor.close).toHaveBeenCalledWith(4401, 'Editor session expired')
	expect(f.records.has('overlayConfig')).toBe(false)
})

it('releases the pending slot on registration failure and accepts a fresh ticket', async () => {
	const f = await fixture()
	f.records.delete('expiresAt')
	schedule.mockRejectedValueOnce(new Error('Index unavailable'))
	const failed = await f.editor()
	expect(failed.close).toHaveBeenCalledWith(1011, 'Editor unavailable')
	expect(f.clients.size).toBe(0)
	expect((await f.editor()).messages[0]).toMatchObject({
		type: 'ready',
		role: 'editor',
	})
})

it('keeps one early check across repeated editor reconnects', async () => {
	vi.useFakeTimers()
	const f = await fixture()
	f.records.delete('expiresAt')
	const check = Date.now() + retentionMs
	for (let i = 0; i < 5; i++) {
		const editor = await f.editor()
		expect(await f.expire()).toBe(Date.now() + retentionMs)
		vi.advanceTimersByTime(1000)
		await editor.disconnect()
		expect(f.records.get('expiresAt')).toBe(Date.now() + retentionMs)
	}
	expect(schedule).toHaveBeenCalledExactlyOnceWith('test', check)
})

it('rechecks connected editors after a delayed first registration', async () => {
	vi.useFakeTimers()
	const f = await fixture()
	f.records.delete('expiresAt')
	const longer = await digest(token())
	const expiry = Date.now() + 120000
	f.records.set('editorSessions', [
		{ digest: f.session, expiresAt: Date.now() + 60000 },
		{ digest: longer, expiresAt: expiry },
	])
	schedule.mockImplementationOnce(async () => {
		vi.advanceTimersByTime(50)
		const second = await f.connect(await f.ticket(longer), 2)
		await second.send(edit)
	})
	await f.editor()
	expect(new Set(schedule.mock.calls.map(([, at]) => at)).size).toBe(1)
	vi.setSystemTime(expiry + retentionMs - 1)
	expect(await f.expire()).toBe(expiry + retentionMs)
	expect(f.records.get('overlayConfig')).toMatchObject({ revision: 1 })
})

it('finishes first registration before sending the editor a live snapshot', async () => {
	const f = await fixture()
	f.records.delete('expiresAt')
	schedule.mockImplementationOnce(async () => {
		const publisher = await f.connect(f.publisher)
		await publisher.send({
			type: 'playback',
			sequence: 1,
			track: {
				id: 'live',
				artist: 'A',
				title: 'Now',
				playing: true,
				positionMs: 0,
				durationMs: 90000,
				updatedAt: 0,
			},
		})
	})
	const editor = await f.editor()
	expect(editor.messages.map((m) => m.type)).toEqual([
		'ready',
		'config.snapshot',
		'publisher.status',
		'playback',
	])
	expect(editor.messages[2]).toMatchObject({ connected: true })
	expect(editor.messages[3]).toMatchObject({ track: { id: 'live' } })
})

it('retains a recent save for 90 days after the last connected editor expires', async () => {
	vi.useFakeTimers()
	const f = await fixture()
	const editor = await f.editor()
	vi.advanceTimersByTime(59000)
	await editor.send(edit)
	const deadline = Date.now() + 1000 + retentionMs
	vi.advanceTimersByTime(2000)
	expect(await f.expire()).toBe(deadline)
	expect(f.records.get('overlayConfig')).toMatchObject({ revision: 1 })
	vi.setSystemTime(deadline)
	expect(await f.expire()).toBeNull()
	expect(f.records.has('overlayConfig')).toBe(false)
})

it('keeps saved appearance authoritative for legacy playback and late viewers', async () => {
	vi.useFakeTimers()
	const f = await fixture()
	const publisher = await f.connect(f.publisher)
	const viewer = await f.connect(f.viewer)
	const editor = await f.editor()
	expect(editor.messages[2]).toEqual({
		type: 'publisher.status',
		connected: true,
	})
	const track = {
		id: 'test',
		artist: 'artist',
		title: 'title',
		durationMs: 90000,
		positionMs: 0,
		playing: false,
		updatedAt: 0,
		appearance: defaults,
	}
	f.storage.get.mockClear()
	f.storage.put.mockClear()
	await publisher.send({ type: 'playback', track, sequence: 1 })
	expect(f.storage.get).toHaveBeenCalledExactlyOnceWith('editorSessions')
	expect(f.storage.put).not.toHaveBeenCalled()
	await editor.send(edit)
	expect(f.storage.put).toHaveBeenCalledExactlyOnceWith(
		'overlayConfig',
		expect.objectContaining({ revision: 1 })
	)
	expect(viewer.messages.at(-1)).toMatchObject({
		type: 'playback',
		track: { appearance: edit.config.appearance },
	})
	await publisher.send({ type: 'playback', track, sequence: 2 })
	const late = await f.connect(f.viewer)
	expect(late.messages.at(-1)).toMatchObject({
		track: { appearance: edit.config.appearance },
	})
	expect(editor.messages.at(-1)).toHaveProperty(
		'pausedForMs',
		expect.any(Number)
	)
	expect(editor.messages.at(-1)).not.toHaveProperty('track.appearance')
	const playing = { ...track, playing: true, positionMs: 89000 }
	const update = { type: 'playback', track: playing, sequence: 3 }
	await publisher.send(update)
	vi.advanceTimersByTime(3000)
	const count = viewer.messages.length
	await editor.send({ ...edit, baseRevision: 1 })
	expect(viewer.messages).toHaveLength(count)
})

it('bounds editor writes and rejects invalid protocol versions and config documents', async () => {
	expect(
		clientMessage.safeParse({ type: 'auth', token: token(), protocol: 3 })
			.success
	).toBe(false)
	expect(
		clientMessage.safeParse({
			...edit,
			config: { ...edit.config, extra: true },
		}).success
	).toBe(false)
	const f = await fixture()
	const editor = await f.editor()
	for (let i = 0; i < 11; i++) await editor.send({ ...edit, baseRevision: i })
	expect(editor.close).toHaveBeenCalledWith(4429, 'Too many updates')
	expect(f.records.get('overlayConfig')).toMatchObject({ revision: 10 })
})

it('expires unused tickets and stops delivery to revoked editors without disrupting viewers', async () => {
	vi.useFakeTimers()
	const f = await fixture()
	const unused = await f.ticket()
	vi.advanceTimersByTime(30000)
	expect((await f.connect(unused, 2)).close).toHaveBeenCalledWith(
		4401,
		'Invalid session'
	)
	const editor = await f.editor()
	const viewer = await f.connect(f.viewer, 2)
	f.records.delete('editorSessions')
	const publisher = await f.connect(f.publisher)
	expect(editor.close).toHaveBeenCalledWith(4401, 'Editor session expired')
	expect(editor.messages).toHaveLength(4)
	await publisher.send({ type: 'playback', sequence: 1, track: null })
	expect(viewer.messages).toHaveLength(4)
})

async function pairing() {
	const f = await fixture()
	f.records.delete('editorSessions')
	const publisher = await f.connect(f.publisher)
	const ctx = publisher.context
	const actions = route.actions
	if (!actions) throw new Error('Missing actions')
	async function grant(viewerToken = f.viewer) {
		await publisher.send({ type: 'pair', viewerToken })
		const event = publisher.messages.at(-1)
		if (event?.type !== 'pair.granted') throw new Error('Missing grant')
		return digest(event.grant)
	}
	const exchange = (hash: string): Promise<unknown> =>
		actions.pair(ctx, hash, '')
	async function browser() {
		const session = await exchange(await grant())
		if (typeof session !== 'string') throw new Error('Missing session')
		return digest(session)
	}
	return {
		...f,
		publisherSocket: publisher,
		ctx,
		actions,
		grant,
		exchange,
		browser,
	}
}

it('rejects expired, superseded and disconnected publisher grants', async () => {
	vi.useFakeTimers()
	const f = await pairing()
	const first = await f.grant()
	vi.advanceTimersByTime(2000)
	const second = await f.grant()
	expect(await f.exchange(first)).toBeNull()
	vi.advanceTimersByTime(60000)
	expect(await f.exchange(second)).toBeNull()
	const pending = await f.grant()
	await f.connect(f.publisher)
	expect(await f.exchange(pending)).toBeNull()
	const other = await pairing()
	const last = await other.grant()
	await other.publisherSocket.disconnect()
	expect(await other.exchange(last)).toBeNull()
})

it('consumes a grant exactly once and closes the oldest of five browsers, then revokes all', async () => {
	vi.useFakeTimers()
	const f = await pairing()
	const hash = await f.grant()
	const results = await Promise.all([f.exchange(hash), f.exchange(hash)])
	expect(results.filter(Boolean)).toHaveLength(1)
	const first = await digest(String(results.find(Boolean)))
	const old = await f.connect(await f.ticket(first), 2)
	let current = first
	for (let i = 0; i < 4; i++) {
		vi.advanceTimersByTime(3000)
		current = await f.browser()
	}
	expect(old.close).toHaveBeenCalledWith(4401, 'Editor session expired')
	expect(f.records.get('editorSessions')).toHaveLength(4)
	const live = await f.connect(await f.ticket(current), 2)
	expect(await f.actions.logout(f.ctx, first, true)).toBe(false)
	expect(await f.actions.logout(f.ctx, current, true)).toBe(true)
	expect(live.close).toHaveBeenCalledWith(4401, 'Editor session expired')
	expect(f.records.get('editorSessions')).toEqual([])
})

it('expires editor sessions after 30 days and retires an idle socket on sweep', async () => {
	vi.useFakeTimers()
	const f = await pairing()
	const hash = await f.browser()
	const live = await f.connect(await f.ticket(hash), 2)
	vi.advanceTimersByTime(30 * 86400000)
	expect(await f.actions.editorTicket(f.ctx, hash)).toBeNull()
	expect(await f.actions.copyViewer(f.ctx, hash)).toBeNull()
	expect(await f.actions.resetViewer(f.ctx, hash)).toBe('denied')
	expect(await f.actions.expireEditors(f.ctx)).toBeNull()
	expect(live.close).toHaveBeenCalledWith(4401, 'Editor session expired')
	const renewed = await f.browser()
	expect(await f.actions.copyViewer(f.ctx, renewed)).toBe(f.viewer)
	expect(
		(await f.connect(await f.ticket(renewed), 2)).messages[0]
	).toMatchObject({ role: 'editor' })
	expect(await f.actions.editorTicket(f.ctx, hash)).toBeNull()
})

it('imports only the verified viewer URL, binds recovery to its room and keeps stale credentials from undoing a reset', async () => {
	vi.useFakeTimers()
	const f = await pairing()
	const session = await f.exchange(await f.grant(token()))
	const hash = await digest(String(session))
	expect(await f.actions.copyViewer(f.ctx, hash)).toBeNull()
	vi.advanceTimersByTime(3000)
	await f.grant()
	expect(await f.actions.copyViewer(f.ctx, hash)).toBe(f.viewer)
	expect(
		await f.actions.copyViewer({ ...f.ctx, params: { id: 'other' } }, hash)
	).toBeNull()
	expect(JSON.stringify(f.records.get('keys'))).not.toContain(f.viewer)
	vi.advanceTimersByTime(3000)
	const repeat = await f.grant()
	expect(await f.actions.pair(f.ctx, repeat, hash)).toBe(true)
	expect(await f.exchange(repeat)).toBeNull()
	const noKey = {
		...f.ctx,
		env: { ...f.ctx.env, BOXSCAST_RECOVERY_KEY_V1: undefined },
	}
	expect(await f.actions.resetViewer(noKey, hash)).toBe('unavailable')
	expect(await f.actions.copyViewer(f.ctx, hash)).toBe(f.viewer)
	expect(await f.actions.resetViewer(f.ctx, hash)).toBe('ok')
	expect(await f.actions.resetViewer(f.ctx, hash)).toBe('cooldown')
	const next: unknown = await f.actions.copyViewer(f.ctx, hash)
	expect(next).toHaveLength(72)
	expect(next).not.toBe(f.viewer)
	vi.advanceTimersByTime(5000)
	await f.grant()
	expect(await f.actions.copyViewer(f.ctx, hash)).toBe(next)
	await f.publisherSocket.send({ type: 'rotate' })
	expect(f.publisherSocket.close).toHaveBeenCalledWith(
		4403,
		'Dashboard required'
	)
})

it('imports local settings and the existing OBS URL once, even if the acknowledgement is lost', async () => {
	const f = await fixture()
	const closing = await f.connect(f.viewer, 2)
	vi.spyOn(closing.context.connection, 'send').mockRejectedValueOnce(
		new Error('Socket closed')
	)
	const viewer = await f.connect(f.viewer, 2)
	const owner = await f.connect(f.publisher, 2)
	expect(owner.messages[0]).toMatchObject({ migration: true })
	const migrate = {
		type: 'migrate',
		viewerToken: f.viewer,
		appearance: edit.config.appearance,
	}
	await owner.send(migrate)
	expect(owner.messages.at(-1)).toEqual({ type: 'migrated' })
	expect(viewer.messages.at(-1)).toMatchObject({
		type: 'config.updated',
		revision: 1,
		config: edit.config,
	})
	expect(await route.actions?.copyViewer(owner.context, f.session)).toBe(
		f.viewer
	)
	const retry = await f.connect(f.publisher, 2)
	expect(retry.messages[0]).toMatchObject({ migration: false })
	await retry.send({ ...migrate, appearance: defaults })
	expect(retry.messages.at(-1)).toEqual({ type: 'migrated' })
	expect(f.records.get('overlayConfig')).toMatchObject({
		revision: 1,
		config: edit.config,
	})
	await retry.send({ type: 'rotate' })
	expect(retry.close).toHaveBeenCalledWith(4403, 'Dashboard required')
})

it('keeps explicitly saved defaults when an editor saves during import', async () => {
	const f = await fixture()
	const owner = await f.connect(f.publisher, 2)
	const editor = await f.editor()
	const config = { schemaVersion: 1, appearance: defaults }
	await Promise.all([
		editor.send({ ...edit, config }),
		owner.send({
			type: 'migrate',
			viewerToken: token(),
			appearance: edit.config.appearance,
		}),
	])
	expect(owner.messages.at(-1)).toEqual({ type: 'migrated' })
	expect(f.records.get('overlayConfig')).toMatchObject({ revision: 1, config })
	expect(await route.actions?.copyViewer(owner.context, f.session)).toBeNull()
})

it('finishes migration without inventing a saved preference and rejects non-publisher imports', async () => {
	const f = await fixture()
	const migrate = { type: 'migrate', viewerToken: f.viewer }
	const viewer = await f.connect(f.viewer, 2)
	await viewer.send(migrate)
	expect(viewer.close).toHaveBeenCalledWith(4403, 'Forbidden')
	const owner = await f.connect(f.publisher, 2)
	await owner.send(migrate)
	await owner.send({ ...migrate, appearance: defaults })
	expect(f.records.has('overlayConfig')).toBe(false)
	expect((await f.connect(f.publisher, 2)).messages[0]).toMatchObject({
		migration: false,
	})
})

it('keeps the remaining OBS source and dashboard in sync when a viewer closes during disconnect', async () => {
	const f = await fixture()
	const publisher = await f.connect(f.publisher, 2)
	const closing = await f.connect(f.viewer, 2)
	const viewer = await f.connect(f.viewer, 2)
	const editor = await f.editor()
	vi.spyOn(closing.context.connection, 'send').mockRejectedValueOnce(
		new Error('Socket closed')
	)
	await publisher.disconnect()
	expect(viewer.messages).toHaveLength(4)
	expect(viewer.messages.at(-1)).toEqual({ type: 'playback', track: null })
	expect(editor.messages.at(-1)).toEqual({
		type: 'publisher.status',
		connected: false,
	})
})

it('withholds playback on a temporary session lookup failure and permits editor reconnect', async () => {
	const f = await fixture()
	const publisher = await f.connect(f.publisher, 2)
	const editor = await f.editor()
	const viewer = await f.connect(f.viewer, 2)
	f.storage.get.mockRejectedValueOnce(new Error('Storage unavailable'))
	await publisher.send({ type: 'playback', sequence: 1, track: null })
	expect(editor.close).toHaveBeenCalledWith(1011, 'Editor unavailable')
	expect(editor.messages).toHaveLength(4)
	expect(viewer.messages).toHaveLength(4)
	expect((await f.editor()).messages[0]).toMatchObject({ role: 'editor' })
})
