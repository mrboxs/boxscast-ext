/// <reference types="node" />
// Exercise the actual Spicetify bundle without a desktop, credentials or network.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mock } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import { localServer } from '../scripts/local-origin'

const local = process.argv.includes('--local')
const script = readFileSync(
	local ? 'dist/extension-local/boxscast.js' : 'dist/extension/boxscast.js',
	'utf8'
)
assert.doesNotMatch(script, /preact|now-playing|Overlay settings/i)
for (const file of ['LICENSE', 'node_modules/void/LICENSE']) {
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
	ready(migration?: boolean) {
		this.dispatchEvent(new Event('open'))
		this.dispatchEvent(
			new MessageEvent('message', {
				data: JSON.stringify({
					type: 'ready',
					role: 'publisher',
					protocol: 2,
					pairing: migration === undefined ? undefined : true,
					migration,
				}),
			})
		)
	}
}
async function launch() {
	const entries = new Map<string, () => void>()
	class Item {
		constructor(
			name: string,
			_enabled: boolean,
			click: () => void,
			icon: string
		) {
			assert.match(icon, /width="16" height="16"/)
			assert.match(icon, /fill="#fff"/)
			entries.set(name, click)
		}
		register() {
			assert.deepEqual([...entries.keys()], ['Boxscast'])
		}
	}
	class Element {
		className = ''
		role = ''
		children: Array<Element> = []
		textContent = ''
		disabled = false
		onclick?: () => void
		setAttribute(name: string, value: string) {
			Object.assign(this, { [name]: value })
		}
		appendChild(child: Element) {
			this.children.push(child)
		}
	}
	let popup: Element | undefined
	const network = new EventTarget()
	const player = new EventTarget()
	const item = { uri: 'spotify:track:example', name: 'Signal • テスト' }
	runInNewContext(script, {
		window: Object.assign(network, { open: (url: string) => opened.push(url) }),
		WebSocket: Socket,
		document: { createElement: () => new Element() },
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
			Menu: { Item },
			PopupModal: {
				display({ title, content }: { title: string; content: Element }) {
					assert.equal(title, 'Boxscast')
					popup = content
				},
			},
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
	entries.get('Boxscast')?.()
	assert(popup)
	const [style, sharing, open] = popup.children
	assert.match(style.textContent, /data:image\/svg\+xml,%3Csvg/)
	const [details, connect] = sharing.children
	const [heading, label] = details.children
	assert.equal(heading.textContent, 'Playback sharing')
	assert.equal(label.role, 'status')
	assert(connect.onclick && open.onclick)
	return {
		label,
		connect,
		open,
		toggle: connect.onclick,
		dashboard: open.onclick,
		network,
		change(uri: string) {
			item.uri = uri
			player.dispatchEvent(new Event('songchange'))
		},
	}
}

mock.timers.enable({ apis: ['setTimeout'] })
const app = await launch()
assert.equal(app.label.textContent, 'Off')
assert.equal(app.connect.textContent, 'Connect')
assert.equal(app.open.textContent, 'Open Dashboard')
app.dashboard()
assert.equal(opened.pop(), origin + '/dashboard')
assert.equal(sockets.length, 0)
app.toggle()
await setImmediate()
const first = sockets[0]
assert.equal(first.url, origin.replace(/^http/, 'ws') + '/rooms/' + session.id)
first.ready(true)
assert.equal(
	first.sent[0],
	JSON.stringify({ type: 'auth', token: session.publisherToken, protocol: 2 })
)
assert.deepEqual(JSON.parse(first.sent[1]), {
	type: 'migrate',
	viewerToken: session.viewerToken,
	appearance,
})
assert.equal(first.sent.length, 2)
assert(app.open.disabled)
first.dispatchEvent(
	new MessageEvent('message', { data: JSON.stringify({ type: 'migrated' }) })
)
assert.equal(app.connect.textContent, 'Disconnect')
assert.match(app.label.textContent, /Connected/)
assert(!app.open.disabled)
assert.match(first.sent[2], /Signal • テスト/)
assert.doesNotMatch(first.sent[2], /appearance|viewerToken/)
assert.equal(storage.get(key + ':appearance'), JSON.stringify(appearance))
for (const uri of [
	'spotify:ad:example',
	'spotify:local:private',
	'spotify:episode:example',
]) {
	const count: number = first.sent.length
	app.change(uri)
	assert.equal(first.sent.length, count + 1)
	assert.deepEqual(JSON.parse(first.sent[count]), {
		type: 'playback',
		sequence: count - 1,
		track: null,
	})
	app.change('spotify:track:example')
	assert.equal(first.sent.length, count + 2)
	assert.match(first.sent[count + 1], /Signal • テスト/)
}
assert.deepEqual(opened, [])
app.dashboard()
assert.deepEqual(JSON.parse(first.sent.at(-1)!), {
	type: 'pair',
	viewerToken: session.viewerToken,
})
const grant = 'g'.repeat(72)
const granted = new MessageEvent('message', {
	data: JSON.stringify({ type: 'pair.granted', grant }),
})
first.dispatchEvent(granted)
assert.deepEqual(opened, [origin + '/dashboard/' + session.id + '#' + grant])
app.network.dispatchEvent(new Event('offline'))
app.network.dispatchEvent(new Event('online'))
const recovered = sockets[1]
recovered.ready(false)
assert.equal(recovered.sent.length, 2)
assert.equal(storage.get(key + ':enabled'), 'true')
assert.equal(recovered.url, first.url)
assert.match(recovered.sent[1], /"sequence":1/)
assert.match(recovered.sent[1], /"positionMs":42000/)
// A stalled pairing must retire the socket and allow a fresh request.
app.dashboard()
mock.timers.tick(15000)
mock.timers.tick(1500)
assert.equal(recovered.readyState, 3)
const retry = sockets[2]
retry.ready(false)
assert(!app.open.disabled)
app.dashboard()
recovered.dispatchEvent(granted)
assert.equal(opened.length, 1)
retry.dispatchEvent(granted)
mock.timers.tick(15000)
assert.equal(opened.length, 2)
assert.equal(retry.readyState, 1)
retry.close()
mock.timers.reset()
const restart = await launch()
assert.equal(sockets[3].url, first.url)
sockets[3].ready()
restart.dashboard()
assert.equal(sockets[3].sent.length, 2)
restart.toggle()
assert.equal(storage.get(key + ':enabled'), 'false')
assert.equal(sockets[3].readyState, 3)
storage.set(key + ':appearance', '{')
restart.toggle()
await setImmediate()
sockets[4].ready(true)
assert.deepEqual(JSON.parse(sockets[4].sent[1]), {
	type: 'migrate',
	viewerToken: session.viewerToken,
})
restart.toggle()
process.stdout.write(
	'Bundle checks passed (' + Buffer.byteLength(script) + ' bytes)\n'
)
