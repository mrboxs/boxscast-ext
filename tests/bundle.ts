/// <reference types="node" />
// Exercise the actual Spicetify bundle without a desktop, credentials or network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import { localServer } from '../scripts/local-origin'

const local = process.argv.includes('--local')
const script = readFileSync(
	local ? 'dist/extension-local/boxscast.js' : 'dist/extension/boxscast.js',
	'utf8'
)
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
const origin = local
	? localServer().origin
	: (process.env.BOXSCAST_ORIGIN ?? 'https://boxscast-ext.isntboxs.workers.dev')
const key = 'boxscast:' + new URL(origin).origin
const session = {
	id: crypto.randomUUID(),
	publisherToken: 'p'.repeat(72),
	viewerToken: 'v'.repeat(72),
}
const storage = new Map([[key, JSON.stringify(session)]])
const appearance = {
	theme: 'Paper',
	accent: '#123456',
	artwork: false,
	progress: true,
	hideAfter: 30,
}
storage.set(key + ':appearance', JSON.stringify(appearance))
const opened: Array<string> = []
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
	ready(pairing = true) {
		this.dispatchEvent(new Event('open'))
		this.dispatchEvent(
			new MessageEvent('message', {
				data: JSON.stringify({
					type: 'ready',
					role: 'publisher',
					pairing: pairing || undefined,
				}),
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
	const player = new EventTarget()
	const item = { uri: 'spotify:track:example', name: 'Signal • テスト' }
	runInNewContext(script, {
		window: Object.assign(network, { open: (url: string) => opened.push(url) }),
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
				assert.match(message, /Update the Boxscast server/)
			},
			Player: {
				data: { item },
				getDuration: () => 180000,
				getProgress: () => 42000,
				isPlaying: () => true,
				addEventListener: player.addEventListener.bind(player),
			},
		},
	})
	await setImmediate()
	const toggle = entries.get('Broadcast now playing')
	assert(toggle)
	return {
		toggle,
		dashboard: entries.get('Open Dashboard'),
		network,
		change(uri: string) {
			item.uri = uri
			player.dispatchEvent(new Event('songchange'))
		},
	}
}

const app = await launch()
assert.equal(sockets.length, 0)
app.toggle()
await setImmediate()
const first = sockets[0]
assert.equal(first.url, origin.replace(/^http/, 'ws') + '/rooms/' + session.id)
first.ready()
assert.equal(
	first.sent[0],
	JSON.stringify({ type: 'auth', token: session.publisherToken })
)
assert.match(first.sent[1], /Signal • テスト/)
// Phase 5C bundles settings into playback. Keep this fixture for migration.
const initial = JSON.parse(first.sent[1]) as { track: { appearance: unknown } }
assert.deepEqual(initial.track.appearance, appearance)
for (const uri of [
	'spotify:ad:example',
	'spotify:local:private',
	'spotify:episode:example',
]) {
	const count = first.sent.length
	app.change(uri)
	assert.equal(first.sent.length, count + 1)
	assert.deepEqual(JSON.parse(first.sent[count]), {
		type: 'playback',
		sequence: count,
		track: null,
	})
	app.change('spotify:track:example')
	assert.equal(first.sent.length, count + 2)
	assert.match(first.sent[count + 1], /Signal • テスト/)
}
assert(app.dashboard)
assert.deepEqual(opened, [])
app.dashboard()
assert.deepEqual(JSON.parse(first.sent.at(-1)!), {
	type: 'pair',
	viewerToken: session.viewerToken,
})
const grant = 'g'.repeat(72)
first.dispatchEvent(
	new MessageEvent('message', {
		data: JSON.stringify({ type: 'pair.granted', grant }),
	})
)
assert.deepEqual(opened, [origin + '/dashboard/' + session.id + '#' + grant])
app.network.dispatchEvent(new Event('offline'))
app.network.dispatchEvent(new Event('online'))
const recovered = sockets[1]
recovered.ready(false)
app.dashboard()
assert.equal(recovered.sent.length, 2)
assert.equal(storage.get(key + ':enabled'), 'true')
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
