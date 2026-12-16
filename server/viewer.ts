import { digest, token } from './credentials'
import { activeSessions } from './room-config'

type Recovery = { version: 1; iv: Uint8Array; ciphertext: ArrayBuffer }
export type Keys = {
	publisher: string
	viewer: string
	rotatedAt?: number
	generation?: number
	recovery?: Recovery
	paired?: boolean
	migrated?: boolean
}

async function key(secret?: string) {
	if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) return null
	const raw = Uint8Array.from(secret.match(/../g)!, (pair) =>
		parseInt(pair, 16)
	)
	return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [
		'encrypt',
		'decrypt',
	])
}

function algorithm(
	id: string,
	generation: number,
	iv: Uint8Array<ArrayBuffer>
) {
	return {
		name: 'AES-GCM',
		iv,
		additionalData: new TextEncoder().encode(id + ':' + generation),
	}
}

export async function seal(
	id: string,
	generation: number,
	value: string,
	secret?: string
) {
	const aes = await key(secret)
	if (!aes) return
	const iv = crypto.getRandomValues(new Uint8Array(12))
	const ciphertext = await crypto.subtle.encrypt(
		algorithm(id, generation, iv),
		aes,
		new TextEncoder().encode(value)
	)
	return { version: 1 as const, iv, ciphertext }
}

export type AccessContext = {
	storage: DurableObjectStorage
	params: Record<string, string>
	env: { BOXSCAST_RECOVERY_KEY_V1?: string }
}

export async function recover(
	{ storage, params, env }: AccessContext,
	session: string
) {
	if (!(await activeSessions(storage)).some((s) => s.digest === session)) {
		return null
	}
	const keys = await storage.get<Keys>('keys')
	const aes = await key(env.BOXSCAST_RECOVERY_KEY_V1)
	if (!aes || keys?.recovery?.version !== 1) return null
	const { iv, ciphertext } = keys.recovery
	const bytes = await crypto.subtle
		.decrypt(
			algorithm(params.id, keys.generation ?? 0, new Uint8Array(iv)),
			aes,
			ciphertext
		)
		.catch(() => null)
	if (!bytes) return null
	const value = new TextDecoder().decode(bytes)
	const hash = await digest(value)
	return storage.transaction(async (tx) => {
		if ((await tx.get<Keys>('keys'))?.viewer !== hash) return null
		return (await activeSessions(tx)).some((s) => s.digest === session)
			? value
			: null
	})
}

export async function rotateViewer(
	{ storage, params, env }: AccessContext,
	authorized: (() => boolean) | string
) {
	const keys = await storage.get<Keys>('keys')
	if (!keys) return 'denied'
	const generation = (keys.generation ?? 0) + 1
	const value = token()
	const viewer = await digest(value)
	const recovery = await seal(
		params.id,
		generation,
		value,
		env.BOXSCAST_RECOVERY_KEY_V1
	)
	return storage.transaction(async (tx) => {
		const current = await tx.get<Keys>('keys')
		if (!current) return 'denied'
		if (typeof authorized === 'string') {
			if (
				!current.paired ||
				!(await activeSessions(tx)).some((s) => s.digest === authorized)
			) {
				return 'denied'
			}
			if (!recovery) return 'unavailable'
		} else if (current.paired || current.migrated || !authorized()) {
			return 'denied'
		}
		const now = Date.now()
		if (
			current.viewer !== keys.viewer ||
			(current.rotatedAt !== undefined && now - current.rotatedAt < 5000)
		) {
			return 'cooldown'
		}
		await tx.put('keys', {
			...current,
			viewer,
			generation,
			recovery,
			rotatedAt: now,
		})
		return { viewerToken: value }
	})
}
