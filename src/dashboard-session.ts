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

// Strip the one-time grant without losing the router’s history entry.
export function startPairing(
	id = location.pathname.slice('/dashboard/'.length)
) {
	const grant = location.hash.slice(1)
	if (grant) {
		history.replaceState(history.state, '', location.pathname + location.search)
	}
	if (!/^[a-f0-9-]{36}$/.test(id)) return Promise.resolve(null)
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
