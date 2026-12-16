import { useEffect, useRef, useState } from 'react'
import { post } from './dashboard-session'
import { themes } from '../shared/appearance'
import { joinRoom } from '../shared/connection'
import type { ServerMessage, Track } from '../shared/protocol'

type Snapshot = Extract<
	ServerMessage,
	{ type: 'config.snapshot' | 'config.updated' | 'config.conflict' }
>
async function ticket(id: string) {
	const response = await post(id, { action: 'ticket' })
	if (response.status === 401) return null
	if (!response.ok) throw new Error('Ticket unavailable')
	const data: unknown = await response.json()
	if (
		data &&
		typeof data === 'object' &&
		'ticket' in data &&
		typeof data.ticket === 'string'
	) {
		return data.ticket
	}
	return null
}

export default function Dashboard({
	pairing,
}: {
	pairing: Promise<string | null>
}) {
	const [status, setStatus] = useState('Connecting…')
	const [track, setTrack] = useState<Track | null>(null)
	const [notice, setNotice] = useState('')
	const [snapshot, setSnapshot] = useState<Snapshot>()
	const [saving, setSaving] = useState(false)
	const pending = useRef('')
	const socket = useRef<ReturnType<typeof joinRoom> | null>(null)
	useEffect(() => {
		let disposed = false
		function disconnected(terminal: boolean) {
			setSnapshot(undefined)
			setTrack(null)
			pending.current = ''
			setSaving(false)
			setNotice('')
			setStatus(
				terminal
					? 'Open Dashboard from Spotify to pair this browser again.'
					: 'Reconnecting…'
			)
		}
		void pairing.then((id) => {
			if (disposed) return
			if (!id) return disconnected(true)
			socket.current = joinRoom({
				id,
				origin: location.origin,
				role: 'editor',
				ticket: () => ticket(id),
				disconnected,
				message(event) {
					if (import.meta.env.DEV && event.type === 'playback') {
						setTrack(event.track)
					}
					if (event.type === 'publisher.status') {
						setStatus(
							event.connected
								? 'Spotify connected'
								: 'Spotify offline · Editing available'
						)
					}
					if (event.type === 'viewer.changed') {
						setNotice('OBS URL changed. Copy the new URL into OBS.')
					}
					if (
						event.type === 'config.snapshot' ||
						event.type === 'config.updated' ||
						event.type === 'config.conflict'
					) {
						setSnapshot((previous) =>
							previous && previous.revision > event.revision ? previous : event
						)
					}
					if ('requestId' in event && event.requestId === pending.current) {
						pending.current = ''
						setSaving(false)
						setNotice(
							event.type === 'config.saved'
								? 'Theme saved.'
								: event.type === 'config.conflict'
									? 'Another tab saved first. Select your theme again.'
									: 'Save failed. Try again.'
						)
					}
				},
			})
		})
		return () => {
			disposed = true
			socket.current?.close()
		}
	}, [pairing])

	async function copyUrl() {
		const url = manage('copy')
		try {
			if (typeof ClipboardItem !== 'undefined') {
				// WebKit needs the write to start during the click, before the fetch resolves.
				const text = url.then((value) => {
					if (!value) throw new Error('URL unavailable')
					return new Blob([value], { type: 'text/plain' })
				})
				await navigator.clipboard.write([
					new ClipboardItem({ 'text/plain': text }),
				])
			} else {
				const value = await url
				if (!value) return
				await navigator.clipboard.writeText(value)
			}
			setNotice('OBS URL copied.')
		} catch {
			if (await url) setNotice('Copy failed. Check your browser permissions.')
		}
	}

	async function manage(action: 'copy' | 'reset' | 'logout' | 'revokeAll') {
		if (
			action === 'reset' &&
			!window.confirm(
				'Reset your OBS URL? The current link will stop working immediately.'
			)
		) {
			return
		}
		if (
			action === 'revokeAll' &&
			!window.confirm('Sign out all browsers, including this one?')
		) {
			return
		}
		try {
			const id = await pairing
			if (!id) return
			const response = await post(
				id,
				action === 'reset' ? { action, confirm: true } : { action }
			)
			if (
				response.status === 401 ||
				(response.ok && (action === 'logout' || action === 'revokeAll'))
			) {
				socket.current?.close()
				setSnapshot(undefined)
				setNotice('')
				setStatus('Open Dashboard from Spotify to pair this browser again.')
				return
			}
			if (response.status === 409) {
				return setNotice(
					'URL unavailable. Pair from the original extension or reset the link.'
				)
			}
			if (response.status === 429) {
				return setNotice('Wait a few seconds and try again.')
			}
			if (!response.ok) throw new Error('Action failed')
			if (action === 'copy') {
				const data: unknown = await response.json()
				if (
					!data ||
					typeof data !== 'object' ||
					!('url' in data) ||
					typeof data.url !== 'string'
				) {
					throw new Error('URL unavailable')
				}
				return data.url
			}
		} catch {
			setNotice('Action failed. Check your connection and browser permissions.')
		}
	}
	return (
		<main className="mx-auto max-w-xl space-y-6 px-6 py-12">
			<header>
				<h1 className="text-2xl font-semibold">Boxscast Dashboard</h1>
				<output className="mt-2 text-sm text-muted-foreground">{status}</output>
			</header>
			{snapshot && (
				<>
					<section className="space-y-5 rounded-xl border p-5">
						{import.meta.env.DEV && (
							<output className="block break-words border-b pb-4 text-sm">
								<span className="block text-xs text-muted-foreground">
									Local playback · {location.host}
								</span>
								{track
									? (track.playing ? 'Playing' : 'Paused') +
										' · ' +
										track.title +
										' — ' +
										track.artist
									: 'No active track'}
							</output>
						)}
						<label className="flex items-center justify-between gap-4">
							Overlay theme
							<select
								className="rounded-md border bg-background px-3 py-2"
								disabled={saving}
								value={snapshot.config.appearance.theme}
								onChange={(e) => {
									const theme = themes.find((t) => t === e.target.value)
									if (!theme) return
									const requestId = crypto.randomUUID()
									if (
										socket.current?.save({
											type: 'config.update',
											requestId,
											baseRevision: snapshot.revision,
											config: {
												...snapshot.config,
												appearance: { ...snapshot.config.appearance, theme },
											},
										})
									) {
										pending.current = requestId
										setSaving(true)
										setNotice('Saving…')
									}
								}}
							>
								{themes.map((theme) => (
									<option key={theme}>{theme}</option>
								))}
							</select>
						</label>
						<p className="border-t pt-5 text-sm">
							Keep your OBS URL private. Anyone with the link can see your
							playback.
						</p>
						<div className="flex flex-wrap gap-3">
							<button
								className="rounded-md bg-primary px-4 py-2 text-primary-foreground"
								onClick={() => void copyUrl()}
							>
								Copy OBS URL
							</button>
							<button
								className="rounded-md border px-4 py-2"
								onClick={() => void manage('reset')}
							>
								Reset URL
							</button>
						</div>
						<output className="text-sm">{notice}</output>
					</section>
					<footer className="flex flex-wrap gap-5 text-sm underline">
						<button onClick={() => void manage('logout')}>Sign out</button>
						<button onClick={() => void manage('revokeAll')}>
							Sign out all browsers
						</button>
						<a href="/privacy">Privacy policy</a>
					</footer>
				</>
			)}
		</main>
	)
}
