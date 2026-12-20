// Load the typed Void route only for consumers of the browser client.
import type {} from '../browser'
import type { ConfigUpdate } from './config'
import type { Appearance } from './appearance'
import { connect } from 'void/ws'
import type { ServerMessage, Track } from './protocol'

type Options = (
	| { role: 'publisher' | 'viewer'; token: string }
	| { role: 'editor'; ticket: () => Promise<string | null> }
) & {
	origin: string
	id: string
	message: (event: ServerMessage) => void
	disconnected: (terminal: boolean, expired: boolean) => void
}

export function retryDelay(attempt: number) {
	return Math.min(30000, 1000 * 2 ** attempt) + Math.random() * 500
}

export function joinRoom(options: Options) {
	let stopped = false
	let ready = false
	let attempts = 0
	let sequence = 0
	let timer: ReturnType<typeof setTimeout>
	const create = () =>
		connect('/rooms/[id]', {
			params: { id: options.id },
			baseURL: options.origin,
			reconnect: false,
		})
	let socket: ReturnType<typeof create> | undefined

	function stop() {
		stopped = true
		clearTimeout(timer)
		window.removeEventListener('online', resume)
		window.removeEventListener('offline', offline)
	}

	function disconnect(code?: number, reason?: string) {
		const previous = socket
		socket = undefined
		ready = false
		clearTimeout(timer)
		const timedOut =
			options.role === 'editor' && reason === 'Authentication timeout'
		if (
			(code === 4401 && !timedOut) ||
			code === 4403 ||
			code === 4409 ||
			code === 1007
		) {
			stop()
		} else {
			timer = setTimeout(open, retryDelay(attempts++))
		}
		// A stalled handshake may never emit close. Retire it before retrying.
		if (code === undefined) previous?.close(4000, 'Connection interrupted')
		options.disconnected(stopped, code === 4401 && reason === 'Room expired')
	}

	function offline() {
		if (socket) disconnect()
	}
	function resume() {
		if (!socket && !stopped) {
			clearTimeout(timer)
			open()
		}
	}
	function open() {
		if (stopped) return
		try {
			socket = create()
		} catch {
			disconnect()
			return
		}
		const client = socket
		timer = setTimeout(disconnect, 15000)
		const authenticate = async () => {
			if (client !== socket) return
			try {
				const token =
					options.role === 'editor' ? await options.ticket() : options.token
				if (client !== socket) return
				if (!token) {
					disconnect(4401)
					client.close(4401, 'Pair again')
					return
				}
				client.send({
					type: 'auth',
					token,
					protocol: 2,
				})
			} catch {
				if (client === socket) disconnect()
			}
		}
		client.on('open', () => void authenticate())
		client.on('message', (event) => {
			if (client !== socket) return
			if (event.type === 'ready') {
				if (
					event.role !== options.role ||
					(options.role === 'editor' && event.protocol !== 2)
				) {
					disconnect(4403)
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
			if (client === socket) disconnect(code, reason)
		})
	}
	window.addEventListener('online', resume)
	window.addEventListener('offline', offline)
	open()
	return {
		reconnect: offline,
		migrate(viewerToken: string, appearance?: Appearance) {
			if (ready) socket?.send({ type: 'migrate', viewerToken, appearance })
		},
		publish(track: Track | null) {
			if (ready) {
				socket?.send({
					type: 'playback',
					sequence: ++sequence,
					track,
				})
			}
		},
		save(update: ConfigUpdate) {
			if (ready) socket?.send(update)
			return ready
		},
		pair(viewerToken: string) {
			if (ready) socket?.send({ type: 'pair', viewerToken })
			return ready
		},
		close() {
			stop()
			ready = false
			const previous = socket
			socket = undefined
			previous?.close()
		},
	}
}
