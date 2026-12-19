import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { joinRoom } from '../shared/connection'

const sockets: Array<TestSocket> = []
class TestSocket extends EventTarget {
	readyState = 1
	send = vi.fn()
	close = vi.fn()
	constructor() {
		super()
		sockets.push(this)
	}
	authenticate(role = 'publisher') {
		this.dispatchEvent(new Event('open'))
		this.dispatchEvent(
			new MessageEvent('message', {
				data: JSON.stringify({ type: 'ready', role }),
			})
		)
	}
	drop(code = 1006, reason = '') {
		this.dispatchEvent(Object.assign(new Event('close'), { code, reason }))
	}
}
const options = {
	origin: 'https://example.com',
	id: 'room',
	token: 'test',
	role: 'publisher' as const,
	message: vi.fn(),
	disconnected: vi.fn(),
}
beforeEach(() => {
	vi.useFakeTimers()
	vi.stubGlobal('WebSocket', TestSocket)
	vi.stubGlobal('window', new EventTarget())
})
afterEach(() => {
	sockets.length = 0
	vi.clearAllMocks()
	vi.unstubAllGlobals()
	vi.useRealTimers()
})

it('retires a stalled handshake even when close never arrives', () => {
	const room = joinRoom(options)
	vi.advanceTimersByTime(16500)
	expect(sockets).toHaveLength(2)
	expect(sockets[0].close).toHaveBeenCalledOnce()
	sockets[0].authenticate()
	sockets[0].drop(4409)
	expect(options.message).not.toHaveBeenCalled()
	sockets[1].authenticate()
	expect(room.pair('viewer')).toBe(true)
	room.close()
})

it('resends credentials on recovery and resets the sequence without replaying stale updates', () => {
	const room = joinRoom(options)
	sockets[0].authenticate()
	room.publish(null)
	window.dispatchEvent(new Event('offline'))
	room.publish(null)
	expect(room.pair('viewer')).toBe(false)
	window.dispatchEvent(new Event('online'))
	sockets[1].authenticate()
	room.publish(null)
	expect(sockets[1].send.mock.calls).toEqual([
		[JSON.stringify({ type: 'auth', token: 'test', protocol: 2 })],
		[JSON.stringify({ type: 'playback', sequence: 1, track: null })],
	])
	vi.advanceTimersByTime(60000)
	expect(sockets).toHaveLength(2)
	room.close()
})

it.each([4401, 4403, 4409, 1007])(
	'stops retrying after terminal close %i',
	(code) => {
		joinRoom(options)
		sockets[0].drop(code, 'Room expired')
		expect(options.disconnected).toHaveBeenCalledWith(true, code === 4401)
		window.dispatchEvent(new Event('online'))
		vi.advanceTimersByTime(60000)
		expect(sockets).toHaveLength(1)
	}
)

it('backs off after a network failure and cancels pending retries on disable', () => {
	const room = joinRoom(options)
	sockets[0].drop()
	vi.advanceTimersByTime(1500)
	sockets[1].drop()
	vi.advanceTimersByTime(1900)
	expect(sockets).toHaveLength(2)
	room.close()
	window.dispatchEvent(new Event('online'))
	vi.advanceTimersByTime(60000)
	expect(sockets).toHaveLength(2)
})

it('requests a new editor ticket after each reconnect', async () => {
	const ticket = vi
		.fn()
		.mockResolvedValueOnce('first')
		.mockResolvedValueOnce('second')
	const room = joinRoom({ ...options, role: 'editor', ticket })
	for (const [index, token] of ['first', 'second'].entries()) {
		sockets[index].dispatchEvent(new Event('open'))
		await vi.advanceTimersByTimeAsync(0)
		expect(sockets[index].send).toHaveBeenCalledWith(
			JSON.stringify({ type: 'auth', token, protocol: 2 })
		)
		sockets[index].drop(
			4401,
			index === 0 ? 'Authentication timeout' : 'Invalid session'
		)
		vi.advanceTimersByTime(1500)
	}
	expect(sockets).toHaveLength(2)
	room.close()
})

it('ignores malformed frames and skips sends on a closing socket', () => {
	const room = joinRoom(options)
	const client = sockets[0]
	client.authenticate()
	options.message.mockClear()
	for (const data of ['{', 'null', '{}', 'true']) {
		client.dispatchEvent(new MessageEvent('message', { data }))
	}
	expect(options.message).not.toHaveBeenCalled()
	client.readyState = 2
	client.send.mockClear()
	room.publish(null)
	expect(client.send).not.toHaveBeenCalled()
	room.close()
})
