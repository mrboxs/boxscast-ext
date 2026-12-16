import { defaults, type Appearance } from '../shared/appearance'
import type { ConfigUpdate } from '../shared/config'
import type { ServerMessage } from '../shared/protocol'

export type SyncState = {
	appearance: Appearance
	status:
		| 'Loading'
		| 'Up to date'
		| 'Saving'
		| 'Saved'
		| 'Sync failed'
		| 'Conflict'
}

export function createSync(
	send: (update: ConfigUpdate) => boolean,
	render: (state: SyncState) => void
) {
	let revision = -1
	let connected = false
	let committed = defaults
	let draft: Appearance | undefined
	let pending: ConfigUpdate | undefined
	let timer: ReturnType<typeof setTimeout> | undefined
	let status: SyncState['status'] = 'Loading'

	function show(next: SyncState['status']) {
		status = next
		render({ appearance: draft ?? committed, status })
	}

	function fail() {
		clearTimeout(timer)
		pending = undefined
		show(draft ? 'Sync failed' : 'Loading')
	}

	function save() {
		if (!draft || pending || !connected) return
		clearTimeout(timer)
		show('Saving')
		pending = {
			type: 'config.update',
			requestId: crypto.randomUUID(),
			baseRevision: revision,
			config: { schemaVersion: 1, appearance: draft },
		}
		timer = setTimeout(fail, 15000)
		try {
			if (!send(pending)) fail()
		} catch {
			fail()
		}
	}

	function message(event: ServerMessage) {
		if (event.type === 'config.snapshot') connected = true
		if (
			event.type === 'config.snapshot' ||
			event.type === 'config.updated' ||
			event.type === 'config.conflict'
		) {
			if (event.type === 'config.conflict') {
				if (pending?.requestId !== event.requestId) return
				clearTimeout(timer)
				pending = undefined
			}
			if (event.revision >= revision) {
				const changed = event.revision > revision
				revision = event.revision
				committed = event.config.appearance
				// A broadcast can precede our acknowledgement. Never unlock a queued save here.
				if (!draft) show('Up to date')
				else if (!pending && (changed || event.type === 'config.conflict')) {
					clearTimeout(timer)
					show('Conflict')
				}
			} else if (event.type === 'config.conflict') show('Conflict')
			return
		}
		if (event.type !== 'config.saved' && event.type !== 'config.error') return
		if (!pending || event.requestId !== pending.requestId) return
		if (event.type === 'config.error') return fail()
		clearTimeout(timer)
		const sent = pending.config.appearance
		pending = undefined
		if (revision > event.revision) return show('Conflict')
		revision = event.revision
		committed = sent
		if (draft !== sent) return save()
		draft = undefined
		show('Saved')
	}

	return {
		message,
		interrupt() {
			connected = false
			fail()
		},
		edit(patch: Partial<Appearance>) {
			draft = { ...(draft ?? committed), ...patch }
			if (!connected) return show('Sync failed')
			if (pending || status === 'Conflict' || status === 'Sync failed') {
				return show(status)
			}
			clearTimeout(timer)
			show('Saving')
			timer = setTimeout(save, 150)
		},
		retry: save,
		discard() {
			if (pending) return
			clearTimeout(timer)
			draft = undefined
			show('Up to date')
		},
		dispose: () => clearTimeout(timer),
	}
}
