export function post(
	id: string,
	command:
		| { action: 'pair'; grant: string }
		| { action: 'reset'; confirm: true }
		| { action: 'ticket' | 'copy' | 'logout' | 'revokeAll' }
) {
	return fetch('/api/editor/' + id, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(command),
		cache: 'no-store',
	})
}

// Remove the grant before loading the dashboard chunk or replaying effects.
export function startPairing() {
	const id = /^\/dashboard\/([a-f0-9-]{36})$/.exec(location.pathname)?.[1]
	const grant = location.hash.slice(1)
	if (grant) history.replaceState(null, '', location.pathname)
	if (!id) return Promise.resolve(null)
	if (!grant) return Promise.resolve(id)
	return post(id, { action: 'pair', grant }).then(
		(response) =>
			response.ok
				? id
				: response.status === 401
					? ('expired' as const)
					: ('failed' as const),
		() => 'failed' as const
	)
}
