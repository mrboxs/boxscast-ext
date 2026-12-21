/// <reference types="node" />
// Exercise the actual Spicetify bundle without a desktop, credentials or network.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { mock } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import pkg from '../package.json' with { type: 'json' }
import { localServer } from '../scripts/local-origin'

const local = process.argv.includes('--local')
const directory = local ? 'dist/extension-local' : 'dist/extension'
// Spicetify installs just this script, so a second chunk or stylesheet is lost.
assert.deepEqual(
	readdirSync(directory, { encoding: 'utf8', recursive: true }).filter((file) =>
		/\.(?:[cm]?js|css)$/.test(file)
	),
	['boxscast.js']
)
const script = readFileSync(directory + '/boxscast.js', 'utf8')
assert.doesNotMatch(
	script,
	/node_modules\/(?:preact|react|react-dom)\/|@tanstack\/|now-playing|Overlay settings/i
)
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
const official = origin === 'https://boxscast-ext.isntboxs.workers.dev'
if (!local) {
	assert(
		!/(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1|\[::1\])/i.test(script),
		'Hosted bundle contains a loopback URL'
	)
	assert(
		!/BOXSCAST_RECOVERY_KEY|CLOUDFLARE_API_TOKEN|\b[0-9a-fA-F]{64}\b/.test(
			script
		),
		'Hosted bundle contains a server secret reference or possible recovery key'
	)
}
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
const releaseRequests: Array<string> = []
async function launch() {
	let indicator = ''
	let menuLabel = ''
	const entries = new Map<string, () => void>()
	class Item {
		set children(value: string) {
			menuLabel = value
		}
		set trailingIcon(value: string) {
			indicator = value
		}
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
		href = ''
		hidden = false
		role = ''
		children: Array<Element> = []
		textContent = ''
		'aria-disabled' = ''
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
	const navigator = { onLine: true, userActivation: { isActive: true } }
	let playing = true
	let failOpen = false
	const notices: Array<string> = []
	const player = new EventTarget()
	const item = { uri: 'spotify:track:example', name: 'Signal • テスト' }
	runInNewContext(script, {
		fetch: (url: string, options: RequestInit) => {
			releaseRequests.push(url)
			assert.equal(options.credentials, 'omit')
			assert.equal(options.referrerPolicy, 'no-referrer')
			return Promise.resolve(
				Response.json({
					tag_name: 'v100.10.0',
					draft: false,
					prerelease: false,
				})
			)
		},
		navigator,
		window: Object.assign(network, {
			open: (url: string) => {
				if (failOpen) throw new Error('Could not open browser')
				opened.push(url)
				return null
			},
		}),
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
			removeItem: (name: string) => storage.delete(name),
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
				notices.push(message)
			},
			Player: {
				data: { item },
				getDuration: () => 180000,
				getProgress: () => 42000,
				isPlaying: () => playing,
				addEventListener: player.addEventListener.bind(player),
			},
		},
	})
	await setImmediate()
	entries.get('Boxscast')?.()
	assert(popup)
	const [style, sharing, open, hint, footer] = popup.children
	const installed = footer.children[0]
	assert.equal(
		installed.href,
		'https://github.com/mrboxs/boxscast-ext/releases'
	)
	assert.equal(installed.textContent, 'v' + pkg.version)
	assert.equal(
		footer.children.some((child) => child.textContent === 'Local'),
		new URL(origin).hostname === '127.0.0.1'
	)
	assert.match(style.textContent, /data:image\/svg\+xml,%3Csvg/)
	const update = footer.children.at(-1)!
	const [details, connect] = sharing.children
	const [heading, row] = details.children
	const [label, track] = row.children
	assert.equal(track.role, '')
	assert.equal(heading.textContent, 'Playback sharing')
	assert.equal(label.role, 'status')
	assert(connect.onclick && open.onclick)
	return {
		update,
		indicator: () => indicator,
		menuLabel: () => menuLabel,
		label,
		track,
		connect,
		open,
		toggle: connect.onclick,
		dashboard: open.onclick,
		network,
		navigator,
		hint,
		notices,
		setPlaying(value: boolean) {
			playing = value
			player.dispatchEvent(new Event('onplaypause'))
		},
		blockBrowser(value: boolean) {
			failOpen = value
		},
		change(uri: string) {
			item.uri = uri
			player.dispatchEvent(new Event('songchange'))
		},
	}
}

mock.timers.enable({ apis: ['setTimeout'] })
const app = await launch()
assert.equal(app.menuLabel(), 'Boxscast · Off')
assert(app.update.hidden)
assert.equal(app.label.textContent, 'Off')
assert.equal(app.connect.textContent, 'Connect')
assert.equal(app.open.textContent, 'Open Dashboard')
app.blockBrowser(true)
app.dashboard()
assert.match(app.hint.textContent, /Could not open/)
app.blockBrowser(false)
app.dashboard()
assert.doesNotMatch(app.hint.textContent, /Could not open/)
assert.equal(opened.pop(), origin + '/dashboard')
assert.equal(sockets.length, 0)
app.toggle()
assert.equal(app.connect.textContent, 'Cancel')
assert.equal(app.label.textContent, 'Connecting')
app.toggle()
await setImmediate()
assert.equal(sockets.length, 0)
app.toggle()
await setImmediate()
assert.equal(app.menuLabel(), 'Boxscast · Connecting')
assert.equal(releaseRequests.length, 0)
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
assert.equal(app.open['aria-disabled'], 'true')
app.dashboard()
assert.equal(opened.length, 0)
first.dispatchEvent(
	new MessageEvent('message', { data: JSON.stringify({ type: 'migrated' }) })
)
await setImmediate()
assert.equal(app.update.hidden, !official)
assert.equal(app.menuLabel(), 'Boxscast · Connected')
assert.match(app.indicator(), /--spice-button/)
assert.deepEqual(
	releaseRequests,
	official
		? ['https://api.github.com/repos/mrboxs/boxscast-ext/releases/latest']
		: []
)
assert.equal(
	app.update.textContent,
	official ? 'Update available · v100.10.0 ↗' : ''
)
assert.equal(
	app.notices.filter((message) => message.includes('v100.10.0')).length,
	official ? 1 : 0
)
assert.equal(app.connect.textContent, 'Disconnect')
assert.match(app.label.textContent, /Connected/)
assert.equal(app.open['aria-disabled'], 'false')
assert.match(first.sent[2], /Signal • テスト/)
assert.doesNotMatch(first.sent[2], /appearance|viewerToken/)
assert.equal(storage.get(key + ':appearance'), JSON.stringify(appearance))
for (const [uri, label] of [
	['spotify:ad:example', /Waiting for playback/],
	['spotify:local:private', /Local files/],
	['spotify:episode:example', /Podcasts/],
] as const) {
	const count: number = first.sent.length
	app.change(uri)
	assert.match(app.track.textContent, label)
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
assert.match(app.track.textContent, /Sharing your current track/)
app.setPlaying(false)
assert.equal(app.label.textContent, 'Connected')
assert.match(app.track.textContent, /Playback paused/)
app.setPlaying(true)
app.change('spotify:ad:example')
const beforePodcast = first.sent.length
app.change('spotify:episode:example')
assert.match(app.track.textContent, /Podcasts/)
assert.equal(first.sent.length, beforePodcast)
app.change('spotify:track:example')
assert.deepEqual(opened, [])
app.dashboard()
assert.equal(app.open.textContent, 'Opening…')
assert.match(app.hint.textContent, /Opening/)
assert.equal(app.open['aria-disabled'], 'true')
const pendingCount = first.sent.length
app.dashboard()
assert.equal(first.sent.length, pendingCount)
first.dispatchEvent(
	new MessageEvent('message', { data: JSON.stringify({ type: 'pair.error' }) })
)
assert.match(app.hint.textContent, /Could not pair/)
assert.equal(app.open['aria-disabled'], 'false')
app.dashboard()
assert.deepEqual(JSON.parse(first.sent.at(-1)!), {
	type: 'pair',
	viewerToken: session.viewerToken,
})
const grant = 'g'.repeat(72)
const granted = new MessageEvent('message', {
	data: JSON.stringify({ type: 'pair.granted', grant }),
})
app.navigator.userActivation.isActive = false
first.dispatchEvent(granted)
assert.match(app.hint.textContent, /link is ready/)
assert.equal(opened.length, 0)
app.navigator.userActivation.isActive = true
const beforeOpen = first.sent.length
app.dashboard()
assert.equal(first.sent.length, beforeOpen)
assert.deepEqual(opened, [origin + '/dashboard/' + session.id + '#' + grant])
assert.doesNotMatch(app.hint.textContent, /Could not pair/)
app.navigator.onLine = false
app.network.dispatchEvent(new Event('offline'))
assert.equal(app.menuLabel(), 'Boxscast · Reconnecting')
assert.match(app.hint.textContent, /offline/)
assert.equal(app.connect.textContent, 'Cancel')
app.navigator.onLine = true
app.network.dispatchEvent(new Event('online'))
assert.doesNotMatch(app.hint.textContent, /offline/)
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
assert.equal(app.label.textContent, 'Reconnecting')
assert.equal(app.open['aria-disabled'], 'true')
app.dashboard()
assert.equal(opened.length, 1)
assert.match(app.hint.textContent, /Retrying/)
mock.timers.tick(1500)
assert.equal(recovered.readyState, 3)
const retry = sockets[2]
retry.ready(false)
assert.equal(app.open['aria-disabled'], 'false')
assert.match(app.hint.textContent, /Pairing was interrupted/)
app.dashboard()
assert.doesNotMatch(app.hint.textContent, /Pairing was interrupted/)
recovered.dispatchEvent(granted)
assert.equal(opened.length, 1)
retry.dispatchEvent(granted)
mock.timers.tick(15000)
assert.equal(opened.length, 2)
assert.equal(retry.readyState, 1)
retry.close()
mock.timers.reset()
const restart = await launch()
assert.equal(restart.update.textContent, app.update.textContent)
assert.equal(sockets[3].url, first.url)
sockets[3].ready()
restart.dashboard()
assert.match(restart.notices.at(-1)!, /Update the Boxscast server/)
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
sockets[4].dispatchEvent(
	Object.assign(new Event('close'), { code: 4401, reason: 'Room expired' })
)
assert.equal(releaseRequests.length, official ? 1 : 0)
assert.equal(restart.menuLabel(), 'Boxscast · Disconnected')
assert.equal(restart.connect.textContent, 'Retry')
assert.match(restart.hint.textContent, /room expired/)
restart.blockBrowser(true)
restart.dashboard()
assert.match(restart.hint.textContent, /room expired/)
restart.blockBrowser(false)
restart.dashboard()
assert.equal(opened.pop(), origin + '/dashboard')
assert.match(restart.hint.textContent, /room expired/)
assert(!storage.has(key))
storage.set(key, JSON.stringify(session))
restart.toggle()
assert.doesNotMatch(restart.hint.textContent, /room expired/)
restart.toggle()
process.stdout.write(
	'Bundle checks passed (' + Buffer.byteLength(script) + ' bytes)\n'
)
