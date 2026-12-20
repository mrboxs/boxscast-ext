import { menuIcon, showSettings, updateMenu, type Status } from './modal'
import { readAppearance } from '@boxscast/shared/appearance'
import { artworkId } from './artwork'
import type { Track } from '@boxscast/shared/protocol'
import { joinRoom } from '@boxscast/shared/connection'
import { getSession, key, origin, type Session } from './session'
import { createBroadcastState } from '@boxscast/shared/playback'
import { cachedRelease, checkRelease } from './updates'

declare const __BOXSCAST_UPDATES__: boolean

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

function playbackLabel(track: Track | null, player: Player) {
	if (track) {
		return track.playing ? 'Sharing your current track' : 'Playback paused'
	}
	const uri = player.data?.item?.uri
	if (uri?.startsWith('spotify:episode:')) return 'Podcasts aren’t supported'
	if (uri?.startsWith('spotify:local:')) return 'Local files aren’t supported'
	return 'Waiting for playback'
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
	let pendingPath = ''
	let pairingInterrupted = false
	let supportsPairing = false
	let render: ReturnType<typeof showSettings> | undefined
	let responseTimeout: ReturnType<typeof setTimeout> | undefined
	let playback = ''
	let error = ''
	let release = __BOXSCAST_UPDATES__ ? cachedRelease() : undefined
	let menuStatus: Status | undefined
	const refresh = () => {
		if (menuStatus !== status) {
			menuStatus = status
			updateMenu(menu, status)
		}
		render?.(status, pairing, playback, error, release, !!pendingPath)
	}
	const checkUpdates = async () => {
		if (!__BOXSCAST_UPDATES__ || status !== 'Connected') return
		const latest = await checkRelease()
		if (latest === undefined) return
		release = latest ?? undefined
		refresh()
		if (!latest) return
		notify(
			'Boxscast v' +
				latest +
				' is available. Open Profile → Boxscast to update.'
		)
	}
	const report = (message: string) => {
		error = message
		refresh()
		notify(message, true)
	}
	const reconnecting = () => {
		status = 'Reconnecting'
		error =
			navigator.onLine === false
				? 'You’re offline. Boxscast will reconnect automatically.'
				: 'Can’t reach Boxscast. Retrying automatically.'
		refresh()
	}
	const openDashboard = (path: string) => {
		// Opening the sample dashboard doesn't recover an expired room.
		const disconnected = status === 'Disconnected'
		if (!disconnected) error = ''
		try {
			// With noopener, even a successful open can return null.
			window.open(origin + path, '_blank', 'noopener,noreferrer')
		} catch {
			const message =
				'Could not open the dashboard. Check your browser and try again.'
			if (disconnected) notify(message, true)
			else report(message)
			return
		}
		refresh()
	}
	const nextUpdate = createBroadcastState()
	let request: AbortController | undefined
	const sync = (force = false) => {
		if (status !== 'Connected') return
		const current = readTrack(player)
		const label = playbackLabel(current, player)
		if (label !== playback || force) {
			playback = label
			refresh()
		}
		const track = nextUpdate(current, force)
		if (track !== undefined) {
			socket?.publish(track)
		}
	}

	function setEnabled(value: boolean, failed = false) {
		request?.abort()
		request = undefined
		error = ''
		pairingInterrupted = false
		pendingPath = ''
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
			const active = await getSession(current.signal, reconnecting)
			if (current.signal.aborted) return
			session = active
			socket = joinRoom({
				origin,
				id: active.id,
				token: active.publisherToken,
				role: 'publisher',
				message(event) {
					if (event.type === 'ready') {
						error = pairingInterrupted
							? 'Pairing was interrupted. Open the dashboard again to retry.'
							: ''
						pairingInterrupted = false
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
							report('Update the Boxscast server to migrate your settings.')
						}
					}
					if (event.type === 'ready' || event.type === 'migrated') {
						clearTimeout(responseTimeout)
						status = 'Connected'
						sync(true)
						void checkUpdates()
					}
					if (
						pairing &&
						(event.type === 'pair.granted' || event.type === 'pair.error')
					) {
						clearTimeout(responseTimeout)
						pairing = false
						if (event.type === 'pair.error') {
							report('Could not pair. Try again in a few seconds.')
						} else {
							const path = '/dashboard/' + active.id + '#' + event.grant
							if (!navigator.userActivation.isActive) {
								// A delayed reply can outlive the click. Keep the grant in
								// memory for a fresh gesture, within its 60s lifetime.
								pendingPath = path
								responseTimeout = setTimeout(() => {
									pendingPath = ''
									refresh()
								}, 40000)
								refresh()
							} else openDashboard(path)
						}
					}
				},
				disconnected(terminal, expired) {
					if (pairing || pendingPath) pairingInterrupted = true
					pendingPath = ''
					clearTimeout(responseTimeout)
					pairing = false
					if (!terminal) {
						reconnecting()
						return
					}
					setEnabled(false, true)
					if (expired && session?.id === active.id) {
						localStorage.removeItem(key)
						session = undefined
						report(
							'Boxscast room expired. Reconnect and copy the new URL from the dashboard.'
						)
						return
					}
					report('Boxscast session ended. Choose Retry to reconnect.')
				},
			})
		} catch {
			if (current.signal.aborted) return
			setEnabled(false, true)
			report('Could not start Boxscast. Check your connection and try again.')
		}
	}
	const toggle = () => {
		if (status === 'Off' || status === 'Disconnected') void broadcast()
		else setEnabled(false)
	}
	const dashboard = () => {
		if (pairing || status === 'Connecting' || status === 'Reconnecting') return
		if (pendingPath) {
			const path = pendingPath
			pendingPath = ''
			clearTimeout(responseTimeout)
			openDashboard(path)
			return
		}
		if (status !== 'Connected') {
			openDashboard('/dashboard')
			return
		}
		if (!supportsPairing) {
			report('Update the Boxscast server to enable dashboard pairing.')
			return
		}
		if (!session || !socket?.pair(session.viewerToken)) {
			report('Could not start pairing. Try opening the dashboard again.')
			return
		}
		error = ''
		pairing = true
		responseTimeout = setTimeout(() => socket?.reconnect(), 15000)
		refresh()
	}
	const menu = new Menu.Item(
		'Boxscast',
		false,
		() => {
			render = showSettings(modal, toggle, dashboard)
			refresh()
			void checkUpdates()
		},
		menuIcon
	)
	window.addEventListener('online', () => {
		if (status === 'Reconnecting') reconnecting()
	})
	menu.register()
	refresh()
	player.addEventListener('songchange', () => sync())
	player.addEventListener('onplaypause', () => sync())
	player.addEventListener('onprogress', () => sync())
	setInterval(() => sync(), 1000)
	if (localStorage.getItem(key + ':enabled') === 'true') void broadcast()
}
start()
