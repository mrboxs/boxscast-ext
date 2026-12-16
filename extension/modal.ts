import { version } from '../package.json'
import { origin } from './session'

declare const __BOXSCAST_SYMBOL__: string
declare const __BOXSCAST_MODAL_CSS__: string

export const menuIcon = __BOXSCAST_SYMBOL__
	.replace('width="256" height="256"', 'width="16" height="16"')
	.replace('<title>Boxscast</title>', '')

const actions = {
	Off: 'Connect',
	Connecting: 'Cancel',
	Connected: 'Disconnect',
	Reconnecting: 'Cancel',
	Disconnected: 'Retry',
}

export type Status = keyof typeof actions

export function showSettings(
	modal: typeof globalThis.Spicetify.PopupModal,
	toggle: () => void,
	dashboard: () => void
) {
	const content = document.createElement('div')
	content.className = 'boxscast-settings'
	const style = document.createElement('style')
	style.textContent = __BOXSCAST_MODAL_CSS__
	const sharing = document.createElement('div')
	sharing.className = 'boxscast-sharing'
	const details = document.createElement('div')
	const title = document.createElement('strong')
	title.textContent = 'Playback sharing'
	const label = document.createElement('div')
	label.setAttribute('role', 'status')
	details.appendChild(title)
	details.appendChild(label)

	function button(click: () => void) {
		const element = document.createElement('button')
		element.type = 'button'
		element.onclick = click
		return element
	}
	const connect = button(toggle)
	sharing.appendChild(details)
	sharing.appendChild(connect)
	const open = button(dashboard)
	const hint = document.createElement('div')
	hint.className = 'boxscast-hint'
	hint.setAttribute('aria-live', 'polite')
	const footer = document.createElement('div')
	footer.className = 'boxscast-version'
	footer.textContent = 'v' + version
	if (new URL(origin).hostname === '127.0.0.1') {
		const badge = document.createElement('span')
		badge.textContent = 'Local'
		footer.appendChild(badge)
	}
	content.appendChild(style)
	content.appendChild(sharing)
	content.appendChild(open)
	content.appendChild(hint)
	content.appendChild(footer)
	modal.display({ title: 'Boxscast', content })
	return (
		status: Status,
		pairing: boolean,
		playback: string,
		error: string
	) => {
		const busy = status === 'Connecting' || status === 'Reconnecting'
		content.setAttribute('data-status', status)
		label.textContent =
			status === 'Connected' ? status + ' · ' + playback : status
		connect.textContent = actions[status]
		open.textContent = pairing ? 'Opening…' : 'Open Dashboard'
		open.setAttribute('aria-busy', String(pairing))
		open.disabled = pairing || busy
		hint.setAttribute('data-error', String(!!error))
		hint.textContent =
			error ||
			(status === 'Connected'
				? 'Customize your overlay and copy your OBS link in the dashboard.'
				: busy
					? 'Waiting for a connection to Boxscast…'
					: 'Connect to share track details with OBS. Audio stays in Spotify.')
	}
}
