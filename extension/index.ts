import { showSettings } from './modal'
import type { Status } from './settings'
import { readAppearance, type Appearance } from '../shared/appearance'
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
	const appearanceKey = key + ':appearance'
	let appearance = readAppearance(localStorage.getItem(appearanceKey))
	let status: Status = 'Off'
	let pairing = false
	let supportsPairing = false
	let refresh: (() => void) | undefined
	let pending: ReturnType<typeof setTimeout> | undefined
	const preview = () => readTrack(player)
	const nextUpdate = createBroadcastState()
	let request: AbortController | undefined
	const sync = (force = false) => {
		if (status !== 'Connected') return
		const track = nextUpdate(readTrack(player), force)
		if (track !== undefined) {
			socket?.publish(track, appearance)
		}
	}

	function setEnabled(value: boolean, failed = false) {
		request?.abort()
		request = undefined
		status = value ? 'Connecting' : failed ? 'Disconnected' : 'Off'
		pairing = false
		socket?.close()
		socket = undefined
		toggle.setState(value)
		refresh?.()
		localStorage.setItem(key + ':enabled', String(value))
	}

	const broadcast = async () => {
		setEnabled(true)
		const current = new AbortController()
		request = current
		try {
			const active = await getSession(current.signal, () => {
				status = 'Reconnecting'
				refresh?.()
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
						status = 'Connected'
						refresh?.()
						sync(true)
					}
					if (
						pairing &&
						(event.type === 'pair.granted' || event.type === 'pair.error')
					) {
						pairing = false
						refresh?.()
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
					pairing = false
					if (!terminal) {
						status = 'Reconnecting'
						refresh?.()
						return
					}
					setEnabled(false, true)
					if (expired && session?.id === active.id) {
						localStorage.removeItem(key)
						session = undefined
						notify(
							'Boxscast room expired. Enable broadcasting again and copy the new URL into OBS.',
							true
						)
						return
					}
					notify(
						'Boxscast session ended. Enable broadcasting to reconnect.',
						true
					)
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
	const enable = (value: boolean) => {
		if (value) void broadcast()
		else setEnabled(false)
	}
	const dashboard = () => {
		if (pairing) return
		if (status === 'Connected' && !supportsPairing) {
			notify('Update the Boxscast server to enable dashboard pairing.', true)
			return
		}
		if (!session || !socket?.pair(session.viewerToken)) {
			notify('Turn on broadcasting to pair this browser.', true)
			return
		}
		pairing = true
		refresh?.()
	}
	const update = (value: Appearance) => {
		appearance = value
		localStorage.setItem(appearanceKey, JSON.stringify(value))
		refresh?.()
		clearTimeout(pending)
		pending = setTimeout(() => sync(true), 150)
	}
	const openSettings = () => {
		refresh = showSettings(modal, () => ({
			status,
			pairing,
			appearance,
			track: preview,
			broadcast: enable,
			dashboard,
			update,
		}))
	}
	const settings = new Menu.Item('Overlay settings', false, openSettings)
	const toggle = new Menu.Item('Broadcast now playing', false, () =>
		enable(!toggle.isEnabled)
	)
	const open = new Menu.Item('Open Dashboard', false, dashboard)
	new Menu.SubMenu('Boxscast', [settings, toggle, open]).register()
	player.addEventListener('songchange', () => sync())
	player.addEventListener('onplaypause', () => sync())
	player.addEventListener('onprogress', () => sync())
	setInterval(() => sync(), 1000)
	if (localStorage.getItem(key + ':enabled') === 'true') void broadcast()
}
start()
