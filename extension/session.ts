declare const __BOXSCAST_ORIGIN__: string
const endpoint = new URL(__BOXSCAST_ORIGIN__)
if (endpoint.protocol !== 'https:' && endpoint.hostname !== '127.0.0.1') {
	throw new Error('Boxscast requires HTTPS outside loopback')
}
export const origin = endpoint.origin
export const key = 'boxscast:' + origin

export type Session = {
	id: string
	publisherToken: string
	viewerToken: string
}

function parse(data: unknown): Session {
	if (
		!data ||
		typeof data !== 'object' ||
		!('id' in data) ||
		typeof data.id !== 'string' ||
		!/^[a-f0-9-]{36}$/.test(data.id) ||
		!('publisherToken' in data) ||
		typeof data.publisherToken !== 'string' ||
		data.publisherToken.length !== 72 ||
		!('viewerToken' in data) ||
		typeof data.viewerToken !== 'string' ||
		data.viewerToken.length !== 72
	) {
		throw new Error('Invalid Boxscast session')
	}
	return {
		id: data.id,
		publisherToken: data.publisherToken,
		viewerToken: data.viewerToken,
	}
}

export function save(session: Session) {
	localStorage.setItem(key, JSON.stringify(session))
}

export async function getSession() {
	const stored = localStorage.getItem(key)
	if (stored) return parse(JSON.parse(stored))
	const response = await fetch(origin + '/api/sessions', {
		method: 'POST',
		credentials: 'omit',
		signal: AbortSignal.timeout(15000),
	})
	if (!response.ok) throw new Error('Session unavailable')
	const session = parse(await response.json())
	save(session)
	return session
}
