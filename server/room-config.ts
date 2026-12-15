import { defaults } from '../shared/appearance'
import { savedConfig, type ConfigUpdate } from '../shared/config'
import { digest, token } from './credentials'

export const initialConfig = {
	revision: 0,
	updatedAt: null,
	config: { schemaVersion: 1 as const, appearance: defaults },
}

export async function readConfig(storage: Pick<DurableObjectStorage, 'get'>) {
	const value = await storage.get('overlayConfig')
	return value === undefined ? initialConfig : savedConfig.parse(value)
}

// TRANS-3 creates and revokes these records after browser pairing. No client
// message can mint a session or elevate a publisher/viewer to editor.
type Session = {
	digest: string
	expiresAt: number
	tickets?: Array<{ hash: string; expiresAt: number }>
}

export async function activeSessions(tx: Pick<DurableObjectStorage, 'get'>) {
	const records = await tx.get<Array<Session>>('editorSessions')
	const now = Date.now()
	return (records ?? [])
		.filter((s) => s.expiresAt > now)
		.map((s) => ({
			...s,
			tickets: (s.tickets ?? []).filter((t) => t.expiresAt > now),
		}))
}

export async function issueEditorTicket(
	storage: DurableObjectStorage,
	sessionDigest: string
) {
	const ticket = token()
	const hash = await digest(ticket)
	return storage.transaction(async (tx) => {
		const active = await activeSessions(tx)
		const session = active.find((s) => s.digest === sessionDigest)
		if (!session) return null
		if (session.tickets.length >= 8) return null
		session.tickets.push({ hash, expiresAt: Date.now() + 30000 })
		await tx.put('editorSessions', active)
		return ticket
	})
}

export function consumeEditorTicket(
	storage: DurableObjectStorage,
	hash: string
) {
	return storage.transaction(async (tx) => {
		const active = await activeSessions(tx)
		const session = active.find((s) => s.tickets.some((t) => t.hash === hash))
		if (!session) return null
		session.tickets = session.tickets.filter((t) => t.hash !== hash)
		await tx.put('editorSessions', active)
		return { sessionDigest: session.digest, expiresAt: session.expiresAt }
	})
}

export function saveConfig(
	storage: DurableObjectStorage,
	sessionDigest: string,
	update: ConfigUpdate
) {
	return storage.transaction(async (tx) => {
		if (!(await activeSessions(tx)).some((s) => s.digest === sessionDigest)) {
			return null
		}
		const current = await readConfig(tx)
		if (update.baseRevision !== current.revision) {
			return { type: 'config.conflict' as const, ...current }
		}
		const next = savedConfig.parse({
			revision: current.revision + 1,
			updatedAt: Date.now(),
			config: update.config,
		})
		await tx.put('overlayConfig', next)
		return { type: 'config.updated' as const, ...next }
	})
}
