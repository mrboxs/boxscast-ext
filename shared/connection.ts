import type { ConfigUpdate } from './config'
import type { Appearance } from './appearance'
import type { ClientMessage, ServerMessage, Track } from './protocol'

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
	const url = new URL(
		'/rooms/' + encodeURIComponent(options.id),
		options.origin
	)
	url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
	let socket: WebSocket | undefined

	function send(message: ClientMessage) {
		if (socket?.readyState === 1) socket.send(JSON.stringify(message))
	}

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
			socket = new WebSocket(url.href)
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
				send({
					type: 'auth',
					token,
					protocol: 2,
				})
			} catch {
				if (client === socket) disconnect()
			}
		}
		client.addEventListener('open', () => void authenticate())
		client.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
			if (client !== socket || typeof data !== 'string') return
			let value: unknown
			try {
				// The room validates outbound messages before sending them.
				value = JSON.parse(data)
			} catch {
				return
			}
			if (
				!value ||
				typeof value !== 'object' ||
				!('type' in value) ||
				typeof value.type !== 'string'
			) {
				return
			}
			const event = value as ServerMessage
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
		client.addEventListener('close', ({ code, reason }) => {
			if (client === socket) disconnect(code, reason)
		})
	}
	window.addEventListener('online', resume)
	window.addEventListener('offline', offline)
	open()
	return {
		reconnect: offline,
		migrate(viewerToken: string, appearance?: Appearance) {
			if (ready) send({ type: 'migrate', viewerToken, appearance })
		},
		publish(track: Track | null) {
			if (ready) {
				send({
					type: 'playback',
					sequence: ++sequence,
					track,
				})
			}
		},
		save(update: ConfigUpdate) {
			if (ready) send(update)
			return ready
		},
		pair(viewerToken: string) {
			if (ready) send({ type: 'pair', viewerToken })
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
