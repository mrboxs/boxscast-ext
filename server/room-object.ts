import { DurableObject } from 'cloudflare:workers'
import { clientMessage, serverMessage } from '../shared/protocol'
import {
	actions,
	onClose,
	onConnect,
	onMessage,
	type Connection,
	type Peer,
} from './room'
import { dueKey } from './retention'
import { roomPrefix } from './room-stub'

// Retain the attachment fields used by already hibernating sockets.
type Attachment = { id: string; params: { id: string }; state: Peer | null }

function attachment(socket: WebSocket): Attachment {
	return socket.deserializeAttachment() as Attachment
}

function connection(socket: WebSocket): Connection {
	return {
		id: attachment(socket).id,
		get state() {
			return attachment(socket).state
		},
		setState(state) {
			socket.serializeAttachment({ ...attachment(socket), state })
		},
		send(event) {
			socket.send(JSON.stringify(serverMessage.parse(event)))
			return Promise.resolve()
		},
		close(code, reason) {
			socket.close(code, reason)
		},
	}
}

export class RoomsIdWs extends DurableObject {
	#context(params?: { id: string }) {
		if (!params) {
			const name = this.ctx.id.name
			if (!name?.startsWith(roomPrefix)) throw new Error('Missing room name')
			params = { id: name.slice(roomPrefix.length) }
		}
		return {
			params,
			env: this.env,
			storage: this.ctx.storage,
			room: {
				getConnections: () => this.ctx.getWebSockets().map(connection),
				getConnection: (id: string) => {
					const socket = this.ctx
						.getWebSockets()
						.find((ws) => attachment(ws).id === id)
					return socket && connection(socket)
				},
			},
		}
	}

	fetch(request: Request) {
		const context = this.#context()
		const { 0: client, 1: server } = new WebSocketPair()
		this.ctx.acceptWebSocket(server)
		server.serializeAttachment({
			id: crypto.randomUUID(),
			params: context.params,
			state: null,
		} satisfies Attachment)
		onConnect({ ...context, connection: connection(server) }, request)
		return new Response(null, { status: 101, webSocket: client })
	}

	#socketContext(socket: WebSocket) {
		return {
			...this.#context(attachment(socket).params),
			connection: connection(socket),
		}
	}

	webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
		let value: unknown
		try {
			value = JSON.parse(
				typeof message === 'string'
					? message
					: new TextDecoder().decode(message)
			)
		} catch {
			return socket.close(1007, 'Invalid JSON')
		}
		const parsed = clientMessage.safeParse(value)
		if (!parsed.success) return socket.close(1007, 'Invalid message')
		return onMessage(this.#socketContext(socket), parsed.data)
	}

	webSocketClose(socket: WebSocket, code: number, reason: string) {
		if (socket.readyState !== WebSocket.CLOSED) {
			if ([1004, 1005, 1006, 1015].includes(code)) socket.close()
			else socket.close(code, reason)
		}
		return onClose(this.#socketContext(socket))
	}

	webSocketError(socket: WebSocket) {
		return this.webSocketClose(socket, 1011, 'Connection error')
	}

	// Only Worker bindings can invoke these RPC methods.
	initialize(publisher: string, viewerToken: string) {
		return actions.initialize(this.#context(), publisher, viewerToken)
	}

	pair(grantHash: string, previous: string) {
		return actions.pair(this.#context(), grantHash, previous)
	}

	logout(hash: string, all: boolean) {
		return actions.logout(this.#context(), hash, all)
	}

	editorTicket(hash: string) {
		return actions.editorTicket(this.#context(), hash)
	}

	copyViewer(hash: string) {
		return actions.copyViewer(this.#context(), hash)
	}

	resetViewer(hash: string) {
		return actions.resetViewer(this.#context(), hash)
	}

	// The expiry index lives in a separate instance of the same namespace.
	async schedule(id: string, at: number) {
		await this.ctx.storage.put(dueKey(id, at), id)
	}

	async due(now: number) {
		const entries = await this.ctx.storage.list<string>({
			prefix: 'due:',
			end: dueKey('', now + 1),
			limit: 40,
		})
		return [...entries]
	}

	async finish(
		checked: Array<{ key: string; id: string; next: number | null }>
	) {
		await this.ctx.storage.transaction(async (txn) => {
			for (const { id, next } of checked) {
				if (next !== null) await txn.put(dueKey(id, next), id)
			}
			await txn.delete(checked.map((item) => item.key))
		})
	}

	expire(now: number) {
		return actions.expire(this.#context(), now)
	}

	expireEditors() {
		return actions.expireEditors(this.#context())
	}
}
