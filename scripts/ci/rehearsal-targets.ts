// These are dedicated Workers. Never infer a deployment target from the current branch.
export const rehearsalTargets = {
	staging: {
		name: 'boxscast-ext-staging',
		service: 'boxscast-web-staging',
		SESSION_LIMIT: '582015',
		SOCKET_LIMIT: '582016',
	},
	preview: {
		name: 'boxscast-ext-preview',
		service: 'boxscast-web',
		SESSION_LIMIT: '582017',
		SOCKET_LIMIT: '582018',
	},
} as const

// Void records traffic metadata on the first line after a successful deployment.
export function parseVoidConfig(text: string): unknown {
	return JSON.parse(
		text.replace(/^\/\/ void:published-traffic:v1:[^\n]*\n/, '')
	)
}
