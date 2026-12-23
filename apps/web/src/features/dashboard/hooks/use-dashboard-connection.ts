import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { defaults, type Appearance } from '@boxscast/shared/appearance'
import { joinRoom } from '@boxscast/shared/connection'
import { displayLifetime } from '@boxscast/shared/playback'
import type { Track } from '@boxscast/shared/protocol'
import { post, ticket, type Pairing } from '../dashboard-session'
import { createSync, type SyncState } from '../dashboard-sync'
import { useDashboardActions, type Action } from './use-dashboard-actions'

export type Access =
	| 'Connecting'
	| 'Connected'
	| 'Reconnecting'
	| 'Not paired'
	| 'Expired'
	| 'Signed out'
	| 'Pairing failed'

export function useDashboardConnection(pairing: Pairing) {
	const [access, setAccess] = useState<Access>('Connecting')
	const [connected, setConnected] = useState(false)
	const [track, setTrack] = useState<Track | null>(null)
	const [state, render] = useState<SyncState>({
		appearance: defaults,
		status: 'Loading',
	})
	const editor = useRef<{
		id: string
		sync: ReturnType<typeof createSync>
		signal: AbortSignal
		close: () => void
	} | null>(null)
	const online = access === 'Connected'
	const previewOnly = !online && access !== 'Reconnecting'

	async function request(action: Action) {
		const current = editor.current
		if (!online || !current) return
		const response = await post(
			current.id,
			action === 'reset' ? { action, confirm: true } : { action },
			current.signal
		)
		if (current.signal.aborted) return
		if (
			response.status === 401 ||
			(response.ok && (action === 'logout' || action === 'revokeAll'))
		) {
			current.close()
			setTrack(null)
			setConnected(false)
			setAccess(response.status === 401 ? 'Expired' : 'Signed out')
			return
		}
		return response
	}
	const actions = useDashboardActions(request)
	const onDisconnect = useEffectEvent(actions.clear)
	const onViewerChange = useEffectEvent(() =>
		actions.notify('reset', 'OBS URL changed. Copy the new URL into OBS.')
	)

	useEffect(() => {
		const controller = new AbortController()
		let socket: ReturnType<typeof joinRoom> | undefined
		const sync = createSync(
			(update) => socket?.save(update) ?? false,
			render,
			() => socket?.reconnect()
		)
		let expiry: ReturnType<typeof setTimeout> | undefined
		function close() {
			controller.abort()
			clearTimeout(expiry)
			socket?.close()
			sync.dispose()
			editor.current = null
		}
		function clearPlayback() {
			clearTimeout(expiry)
			setTrack(null)
			setConnected(false)
		}
		void pairing.then((id) => {
			if (controller.signal.aborted) return
			if (!id) return setAccess('Not paired')
			if (id === 'expired') return setAccess('Expired')
			if (id === 'failed') return setAccess('Pairing failed')
			editor.current = { id, sync, signal: controller.signal, close }
			socket = joinRoom({
				id,
				origin: location.origin,
				role: 'editor',
				ticket: () => ticket(id, controller.signal),
				disconnected(terminal) {
					clearPlayback()
					sync.interrupt()
					onDisconnect()
					setAccess(terminal ? 'Expired' : 'Reconnecting')
				},
				message(event) {
					sync.message(event)
					if (event.type === 'config.snapshot') setAccess('Connected')
					if (event.type === 'publisher.status') {
						if (event.connected) setConnected(true)
						else clearPlayback()
					}
					if (event.type === 'playback') {
						clearTimeout(expiry)
						const current = event.track
						if (current?.playing) {
							const ms = displayLifetime(current, event.ageMs ?? 0, 0)
							if (ms !== null) {
								expiry = setTimeout(() => setTrack(null), Math.max(ms, 0))
							}
						}
						setTrack(
							current && {
								...current,
								updatedAt:
									Date.now() - (current.playing ? 0 : (event.pausedForMs ?? 0)),
							}
						)
					}
					if (event.type === 'viewer.changed') onViewerChange()
				},
			})
		})
		return close
	}, [pairing])

	function edit(patch: Partial<Appearance>) {
		if (previewOnly) {
			render((previous) => ({
				...previous,
				appearance: { ...previous.appearance, ...patch },
			}))
		} else editor.current?.sync.edit(patch)
	}
	return {
		access,
		connected,
		track,
		state,
		edit,
		actions,
		retry: () => editor.current?.sync.retry(),
		discard: () => editor.current?.sync.discard(),
	}
}
