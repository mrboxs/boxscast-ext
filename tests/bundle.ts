/// <reference types="node" />
// Exercise the actual Spicetify bundle without a desktop, credentials or network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'

const script = readFileSync('dist/extension/boxscast.js', 'utf8')
for (const file of [
	'LICENSE',
	'node_modules/preact/LICENSE',
	'node_modules/void/LICENSE',
]) {
	const notice = readFileSync(file, 'utf8').trim().replaceAll('\r\n', '\n')
	assert(
		script.replaceAll('\r\n', '\n').includes(notice),
		'Missing notice from ' + file
	)
}
const origin =
	process.env.BOXSCAST_ORIGIN ?? 'https://boxscast-ext.isntboxs.workers.dev'
const key = 'boxscast:' + new URL(origin).origin
const session = {
	id: crypto.randomUUID(),
	publisherToken: 'p'.repeat(72),
	viewerToken: 'v'.repeat(72),
}
const storage = new Map([[key, JSON.stringify(session)]])
const sockets: Array<Socket> = []
class Socket extends EventTarget {
	readyState = 1
	sent: Array<string> = []
	constructor(readonly url: string) {
		super()
		sockets.push(this)
	}
	send(data: string) {
		this.sent.push(data)
	}
	close() {
		this.readyState = 3
	}
	ready() {
		this.dispatchEvent(new Event('open'))
		this.dispatchEvent(
			new MessageEvent('message', {
				data: JSON.stringify({ type: 'ready', role: 'publisher' }),
			})
		)
	}
}
async function launch() {
	const entries = new Map<string, () => void>()
	class Item {
		isEnabled = false
		constructor(name: string, enabled: boolean, click: () => void) {
			this.isEnabled = enabled
			entries.set(name, click)
		}
		setState(enabled: boolean) {
			this.isEnabled = enabled
		}
	}
	class SubMenu {
		register() {
			assert(entries.has('Overlay settings'))
		}
	}
	const network = new EventTarget()
	runInNewContext(script, {
		window: network,
		WebSocket: Socket,
		URL,
		AbortController,
		AbortSignal,
		setTimeout,
		clearTimeout,
		setInterval: () => 0,
		localStorage: {
			getItem: (name: string) => storage.get(name) ?? null,
			setItem: (name: string, value: string) => storage.set(name, value),
		},
		Spicetify: {
			Menu: { Item, SubMenu },
			PopupModal: {},
			showNotification(message: string) {
				assert.fail(message)
			},
			Player: {
				data: {
					item: { uri: 'spotify:track:example', name: 'Signal • テスト' },
				},
				getDuration: () => 180000,
				getProgress: () => 42000,
				isPlaying: () => true,
				addEventListener: () => undefined,
			},
		},
	})
	await setImmediate()
	const toggle = entries.get('Broadcast now playing')
	assert(toggle)
	return { toggle, network }
}

const app = await launch()
assert.equal(sockets.length, 0)
app.toggle()
await setImmediate()
const first = sockets[0]
first.ready()
assert.equal(
	first.sent[0],
	JSON.stringify({ type: 'auth', token: session.publisherToken })
)
assert.match(first.sent[1], /Signal • テスト/)
app.network.dispatchEvent(new Event('offline'))
app.network.dispatchEvent(new Event('online'))
const recovered = sockets[1]
recovered.ready()
assert.equal(recovered.url, first.url)
assert.match(recovered.sent[1], /"sequence":1/)
assert.match(recovered.sent[1], /"positionMs":42000/)
recovered.close()
const restart = await launch()
assert.equal(sockets[2].url, first.url)
sockets[2].ready()
restart.toggle()
assert.equal(storage.get(key + ':enabled'), 'false')
assert.equal(sockets[2].readyState, 3)
process.stdout.write('Bundle checks passed\n')
