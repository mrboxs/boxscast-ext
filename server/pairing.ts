import type { Appearance } from '@boxscast/shared/appearance'
import { digest, token } from './credentials'
import { activeSessions, readConfig } from './room-config'
import { seal, type Keys, type AccessContext } from './viewer'

export const sessionSeconds = 30 * 86400
type Grant = { hash: string; connectionId: string; expiresAt: number }

async function viewerRecovery(
	{ storage, params, env }: AccessContext,
	viewerToken: string
) {
	const keys = await storage.get<Keys>('keys')
	if (!keys) return null
	const recovery =
		!keys.recovery && (await digest(viewerToken)) === keys.viewer
			? await seal(
					params.id,
					keys.generation ?? 0,
					viewerToken,
					env.BOXSCAST_RECOVERY_KEY_V1
				)
			: undefined
	return recovery && { viewer: keys.viewer, sealed: recovery }
}

export async function migratePublisher(
	ctx: AccessContext,
	connected: () => boolean,
	viewerToken: string,
	appearance?: Appearance
) {
	const recovery = await viewerRecovery(ctx, viewerToken)
	return ctx.storage.transaction(async (tx) => {
		const keys = await tx.get<Keys>('keys')
		if (!keys || keys.migrated || !connected()) return
		const current = await readConfig(tx)
		if (recovery && !keys.recovery && keys.viewer === recovery.viewer) {
			keys.recovery = recovery.sealed
		}
		await tx.put('keys', { ...keys, migrated: true })
		if (!appearance || current.revision !== 0) return
		const config = {
			revision: 1,
			updatedAt: Date.now(),
			config: { schemaVersion: 1 as const, appearance },
		}
		await tx.put('overlayConfig', config)
		return { type: 'config.updated' as const, ...config }
	})
}

// Bind the one-time grant to the live publisher, including across hibernation.
export async function grantAccess(
	{ storage, params, env }: AccessContext,
	connectionId: string,
	connected: () => boolean,
	viewerToken: string
) {
	const grant = token()
	const hash = await digest(grant)
	const recovery = await viewerRecovery({ storage, params, env }, viewerToken)
	return storage.transaction(async (tx) => {
		const current = await tx.get<Keys>('keys')
		const previous = await tx.get<Grant>('grant')
		const now = Date.now()
		if (!current || !connected()) return null
		if (
			previous?.connectionId === connectionId &&
			previous.expiresAt > now + 58000
		) {
			return null
		}
		if (recovery && !current.recovery && current.viewer === recovery.viewer) {
			await tx.put('keys', { ...current, recovery: recovery.sealed })
		}
		await tx.put('grant', { hash, connectionId, expiresAt: now + 60000 })
		return grant
	})
}

export async function exchange(
	storage: DurableObjectStorage,
	hash: string,
	previous: string,
	connected: (id: string) => boolean
) {
	const session = token()
	const sessionDigest = await digest(session)
	return storage.transaction(async (tx) => {
		const grant = await tx.get<Grant>('grant')
		const keys = await tx.get<Keys>('keys')
		const sessions = await activeSessions(tx)
		if (
			!keys ||
			!grant ||
			grant.hash !== hash ||
			grant.expiresAt <= Date.now() ||
			!connected(grant.connectionId)
		) {
			return null
		}
		await tx.delete('grant')
		// Keep the existing cookie and absolute expiry for other tabs.
		if (sessions.some((s) => s.digest === previous)) return true
		const next = sessions.slice(-3)
		next.push({
			digest: sessionDigest,
			expiresAt: Date.now() + sessionSeconds * 1000,
			tickets: [],
		})
		await tx.put('keys', { ...keys, paired: true })
		await tx.put('editorSessions', next)
		return session
	})
}

export function revoke(
	storage: DurableObjectStorage,
	hash: string,
	all: boolean
) {
	return storage.transaction(async (tx) => {
		const sessions = await activeSessions(tx)
		if (!sessions.some((s) => s.digest === hash)) return false
		await tx.put(
			'editorSessions',
			all ? [] : sessions.filter((s) => s.digest !== hash)
		)
		if (all) await tx.delete('grant')
		return true
	})
}
