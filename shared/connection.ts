import { connect } from 'void/ws'
import type { ServerMessage, Track } from './protocol'

type Options = {
	origin: string
	id: string
	token: string
	role: 'publisher' | 'viewer'
	message: (event: ServerMessage) => void
	disconnected: (terminal: boolean, expired: boolean) => void
}

export function joinRoom(options: Options) {
	let stopped = false
	let ready = false
	let attempts = 0
	let sequence = 0
	let timer: ReturnType<typeof setTimeout>
	let socket: ReturnType<typeof open>

	function open() {
		const client = connect('/rooms/[id]', {
			params: { id: options.id },
			baseURL: options.origin,
			reconnect: false,
		})
		timer = setTimeout(() => client.close(4000, 'Connection timeout'), 15000)
		client.on('open', () => client.send({ type: 'auth', token: options.token }))
		client.on('message', (event) => {
			if (stopped) return
			if (event.type === 'ready') {
				if (event.role !== options.role) {
					client.close(4403, 'Wrong role')
					return
				}
				clearTimeout(timer)
				ready = true
				attempts = 0
				sequence = 0
			}
			if (ready) options.message(event)
		})
		client.on('close', ({ code, reason }) => {
			if (stopped) return
			clearTimeout(timer)
			ready = false
			stopped = code === 4401 || code === 4403 || code === 4409 || code === 1007
			options.disconnected(stopped, code === 4401 && reason === 'Room expired')
			if (!stopped) {
				const delay =
					Math.min(30000, 1000 * 2 ** attempts++) + Math.random() * 500
				timer = setTimeout(() => {
					socket = open()
				}, delay)
			}
		})
		return client
	}
	socket = open()
	return {
		publish(track: Track | null) {
			if (ready) socket.send({ type: 'playback', sequence: ++sequence, track })
		},
		rotate() {
			if (ready) socket.send({ type: 'rotate' })
			return ready
		},
		close() {
			stopped = true
			ready = false
			clearTimeout(timer)
			socket.close()
		},
	}
}
