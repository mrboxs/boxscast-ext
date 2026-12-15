export function token() {
	return crypto.randomUUID() + crypto.randomUUID()
}

export async function digest(value: string) {
	const hash = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(value)
	)
	return btoa(String.fromCharCode(...new Uint8Array(hash)))
}

export function allowedOrigin(request: Request) {
	const origin = request.headers.get('Origin')
	return (
		!origin ||
		origin === new URL(request.url).origin ||
		origin === 'https://xpui.app.spotify.com' ||
		origin === 'https://open.spotify.com'
	)
}
