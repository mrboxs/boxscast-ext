declare const __BOXSCAST_SYMBOL__: string
declare const __BOXSCAST_MODAL_CSS__: string

export const menuIcon = __BOXSCAST_SYMBOL__
	.replace('width="256" height="256"', 'width="16" height="16"')
	.replace('<title>Boxscast</title>', '')

export type Status =
	| 'Off'
	| 'Connecting'
	| 'Connected'
	| 'Reconnecting'
	| 'Disconnected'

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
	content.appendChild(style)
	content.appendChild(sharing)
	content.appendChild(open)
	content.appendChild(hint)
	modal.display({ title: 'Boxscast', content })
	return (status: Status, pairing: boolean) => {
		const enabled = status !== 'Off' && status !== 'Disconnected'
		const connected = status === 'Connected'
		content.setAttribute('data-status', status)
		label.textContent = status
		connect.textContent = enabled ? 'Disconnect' : 'Connect'
		open.textContent = pairing ? 'Opening…' : 'Open Dashboard'
		open.disabled = pairing || (enabled && !connected)
		hint.textContent = enabled
			? 'Customize your overlay and copy your OBS link in the dashboard.'
			: 'Connect to share track details with OBS. Audio stays in Spotify.'
	}
}
