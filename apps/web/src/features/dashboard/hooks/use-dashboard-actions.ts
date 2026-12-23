import { useEffect, useState } from 'react'

type UrlAction = 'copy' | 'reset'
export type Action = UrlAction | 'logout' | 'revokeAll'
type Notice = { action: Action; message: string; copied?: boolean }

export function useDashboardActions(
	request: (action: Action) => Promise<Response | undefined>
) {
	const [notice, setNotice] = useState<Notice>()
	const [tooltip, setTooltip] = useState<UrlAction>()
	function notify(action: Action, message: string, copied = false) {
		setNotice({ action, message, copied })
		setTooltip(action === 'copy' || action === 'reset' ? action : undefined)
	}

	useEffect(() => {
		if (!notice) return
		const timer = setTimeout(
			() => {
				setNotice(undefined)
				setTooltip((current) =>
					current === notice.action ? undefined : current
				)
			},
			notice.copied ? 2000 : 5000
		)
		return () => clearTimeout(timer)
	}, [notice])
	function clear() {
		setNotice(undefined)
		setTooltip(undefined)
	}
	async function manage(action: Action) {
		try {
			const response = await request(action)
			if (!response) return clear()
			if (response.status === 409) {
				return notify(
					action,
					'URL unavailable. Pair from the original extension or reset the link.'
				)
			}
			if (response.status === 429) {
				return notify(action, 'Wait a few seconds and try again.')
			}
			if (!response.ok) throw new Error('Action failed')
			if (action === 'copy') {
				const data: unknown = await response.json()
				if (
					!data ||
					typeof data !== 'object' ||
					!('url' in data) ||
					typeof data.url !== 'string'
				) {
					throw new Error('URL unavailable')
				}
				return data.url
			}
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return
			notify(
				action,
				'Action failed. Check your connection and browser permissions.'
			)
		}
	}
	function tooltipProps(action: UrlAction) {
		return {
			open: tooltip === action,
			onOpenChange(open: boolean) {
				setTooltip((current) =>
					open ? action : current === action ? undefined : current
				)
			},
		}
	}
	return { manage, notice, notify, clear, tooltipProps }
}

export type DashboardActions = ReturnType<typeof useDashboardActions>
