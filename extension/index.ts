import { artworkId } from './artwork'
import type { Track } from '../shared/protocol'
import { joinRoom } from '../shared/connection'
import { getSession, key, origin, save, type Session } from './session'
import { shouldPublish } from '../shared/playback'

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
	if (!player || !Menu || !notify) {
		setTimeout(start, 500)
		return
	}

	let socket: ReturnType<typeof joinRoom> | undefined
	let session: Session | undefined
	let enabled = false
	let connected = false
	let last: Track | null = null
	let generation = 0
	const sync = (force = false) => {
		if (!connected) return
		const track = readTrack(player)
		if (force || shouldPublish(last, track)) {
			socket?.publish(track)
			last = track
		}
	}

	function setEnabled(value: boolean) {
		generation++
		enabled = value
		connected = false
		socket?.close()
		socket = undefined
		toggle.setState(value)
		localStorage.setItem(key + ':enabled', String(value))
	}

	const broadcast = async () => {
		setEnabled(true)
		const current = generation
		try {
			const active = await getSession()
			if (current !== generation) return
			session = active
			socket = joinRoom({
				origin,
				id: active.id,
				token: active.publisherToken,
				role: 'publisher',
				message(event) {
					if (event.type === 'ready') {
						connected = true
						sync(true)
					}
					if (event.type === 'rotated') {
						active.viewerToken = event.viewerToken
						save(active)
						notify('Boxscast URL reset. Copy the new URL into OBS.')
					}
				},
				disconnected(terminal) {
					connected = false
					if (terminal) {
						setEnabled(false)
						notify(
							'Boxscast session ended. Enable broadcasting to reconnect.',
							true
						)
					}
				},
			})
		} catch {
			if (current !== generation) return
			setEnabled(false)
			notify(
				'Could not start Boxscast. Check your connection and try again.',
				true
			)
		}
	}
	const toggle = new Menu.Item('Broadcast now playing', false, () => {
		if (enabled) setEnabled(false)
		else void broadcast()
	})
	const copy = new Menu.Item('Copy OBS URL', false, () => {
		if (!session || !connected || !api.Platform) {
			notify('Enable Boxscast and wait for a connection first.', true)
			return
		}
		const url = origin + '/overlay/' + session.id + '#' + session.viewerToken
		void api.Platform.ClipboardAPI.copy(url).then(
			() => notify('Boxscast URL copied'),
			() => notify('Could not copy URL', true)
		)
	})
	const reset = new Menu.Item('Reset OBS URL', false, () => {
		if (!socket?.rotate()) {
			notify('Connect Boxscast before resetting the URL.', true)
		}
	})
	new Menu.SubMenu('Boxscast', [toggle, copy, reset]).register()
	player.addEventListener('songchange', () => sync(true))
	player.addEventListener('onplaypause', () => sync(true))
	player.addEventListener('onprogress', () => sync())
	setInterval(() => sync(), 1000)
	if (localStorage.getItem(key + ':enabled') === 'true') void broadcast()
}
start()
