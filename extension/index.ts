import { menuIcon, showSettings, type Status } from './modal'
import { readAppearance } from '../shared/appearance'
import { artworkId } from './artwork'
import type { Track } from '../shared/protocol'
import { joinRoom } from '../shared/connection'
import { getSession, key, origin, type Session } from './session'
import { createBroadcastState } from '../shared/playback'

// Spotify can load or clear the player before a track is available.
type Player = Pick<
	typeof globalThis.Spicetify.Player,
	'getDuration' | 'getProgress' | 'isPlaying' | 'addEventListener'
> & {
	data?: {
		item?: {
			uri: string
			name: string
			artists?: Array<{ name: string }>
			metadata?: Record<string, string | undefined>
			album?: { images?: Array<{ url: string }> }
			images?: Array<{ url: string }>
		}
	}
}

function readTrack(player: Player): Track | null {
	const item = player.data?.item
	if (!item?.uri.startsWith('spotify:track:')) return null
	const durationMs = player.getDuration()
	if (!durationMs) return null
	const artist =
		item.artists?.map(({ name }) => name).join(', ') ??
		item.metadata?.artist_name ??
		'Unknown artist'
	return {
		id: item.uri,
		artworkId: artworkId(item),
		title: item.name.slice(0, 512),
		artist: artist.slice(0, 512),
		durationMs,
		positionMs: Math.max(0, Math.min(durationMs, player.getProgress())),
		playing: player.isPlaying(),
		updatedAt: Date.now(),
	}
}

function start() {
	const host: {
		Spicetify?: Partial<typeof globalThis.Spicetify> & { Player?: Player }
	} = globalThis
	const api = host.Spicetify
	const player = api?.Player
	const Menu = api?.Menu
	const notify = api?.showNotification
	const modal = api?.PopupModal
	if (!player || !Menu || !notify || !modal) {
		setTimeout(start, 500)
		return
	}

	let socket: ReturnType<typeof joinRoom> | undefined
	let session: Session | undefined
	let status: Status = 'Off'
	let pairing = false
	let supportsPairing = false
	let render: ReturnType<typeof showSettings> | undefined
	let responseTimeout: ReturnType<typeof setTimeout> | undefined
	const refresh = () => render?.(status, pairing)
	const nextUpdate = createBroadcastState()
	let request: AbortController | undefined
	const sync = (force = false) => {
		if (status !== 'Connected') return
		const track = nextUpdate(readTrack(player), force)
		if (track !== undefined) {
			socket?.publish(track)
		}
	}

	function setEnabled(value: boolean, failed = false) {
		request?.abort()
		request = undefined
		status = value ? 'Connecting' : failed ? 'Disconnected' : 'Off'
		pairing = false
		socket?.close()
		socket = undefined
		clearTimeout(responseTimeout)
		refresh()
		localStorage.setItem(key + ':enabled', String(value))
	}

	const broadcast = async () => {
		setEnabled(true)
		const current = new AbortController()
		request = current
		try {
			const active = await getSession(current.signal, () => {
				status = 'Reconnecting'
				refresh()
			})
			if (current.signal.aborted) return
			session = active
			socket = joinRoom({
				origin,
				id: active.id,
				token: active.publisherToken,
				role: 'publisher',
				message(event) {
					if (event.type === 'ready') {
						supportsPairing = event.pairing === true
						if (event.migration) {
							const appearance = readAppearance(
								localStorage.getItem(key + ':appearance')
							)
							responseTimeout = setTimeout(() => socket?.reconnect(), 15000)
							socket?.migrate(active.viewerToken, appearance)
							return
						}
						if (event.migration === undefined) {
							notify(
								'Update the Boxscast server to migrate your settings.',
								true
							)
						}
					}
					if (event.type === 'ready' || event.type === 'migrated') {
						clearTimeout(responseTimeout)
						status = 'Connected'
						refresh()
						sync(true)
					}
					if (
						pairing &&
						(event.type === 'pair.granted' || event.type === 'pair.error')
					) {
						clearTimeout(responseTimeout)
						pairing = false
						refresh()
						if (event.type === 'pair.error') {
							notify('Could not pair. Try again in a few seconds.', true)
						} else {
							window.open(
								origin + '/dashboard/' + active.id + '#' + event.grant,
								'_blank',
								'noopener,noreferrer'
							)
						}
					}
				},
				disconnected(terminal, expired) {
					clearTimeout(responseTimeout)
					pairing = false
					if (!terminal) {
						status = 'Reconnecting'
						refresh()
						return
					}
					setEnabled(false, true)
					if (expired && session?.id === active.id) {
						localStorage.removeItem(key)
						session = undefined
						notify(
							'Boxscast room expired. Reconnect and copy the new URL from the dashboard.',
							true
						)
						return
					}
					notify('Boxscast session ended. Choose Connect to try again.', true)
				},
			})
		} catch {
			if (current.signal.aborted) return
			setEnabled(false, true)
			notify(
				'Could not start Boxscast. Check your connection and try again.',
				true
			)
		}
	}
	const toggle = () => {
		if (status === 'Off' || status === 'Disconnected') void broadcast()
		else setEnabled(false)
	}
	const dashboard = () => {
		if (pairing) return
		if (status !== 'Connected') {
			window.open(origin + '/dashboard', '_blank', 'noopener,noreferrer')
			return
		}
		if (!supportsPairing) {
			notify('Update the Boxscast server to enable dashboard pairing.', true)
			return
		}
		if (!session || !socket?.pair(session.viewerToken)) {
			notify('Turn on broadcasting to pair this browser.', true)
			return
		}
		pairing = true
		responseTimeout = setTimeout(() => socket?.reconnect(), 15000)
		refresh()
	}
	new Menu.Item(
		'Boxscast',
		false,
		() => {
			render = showSettings(modal, toggle, dashboard)
			refresh()
		},
		menuIcon
	).register()
	player.addEventListener('songchange', () => sync())
	player.addEventListener('onplaypause', () => sync())
	player.addEventListener('onprogress', () => sync())
	setInterval(() => sync(), 1000)
	if (localStorage.getItem(key + ':enabled') === 'true') void broadcast()
}
start()
