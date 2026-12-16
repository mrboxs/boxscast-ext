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
	content.style.cssText = 'display:grid;gap:12px;padding:0 0 8px'
	const label = document.createElement('div')
	label.setAttribute('role', 'status')
	function button(click: () => void) {
		const element = document.createElement('button')
		element.type = 'button'
		element.style.cssText =
			'border-radius:24px;padding:12px 20px;font:inherit;font-weight:700;cursor:pointer'
		element.onclick = click
		return element
	}
	const connect = button(toggle)
	connect.style.background = 'var(--spice-button, #1ed760)'
	connect.style.color = 'var(--spice-main, #121212)'
	connect.style.border = 'none'
	const open = button(dashboard)
	open.style.background = 'transparent'
	open.style.border = '1px solid var(--spice-subtext, #aaa)'
	open.style.color = 'inherit'
	content.appendChild(label)
	content.appendChild(connect)
	content.appendChild(open)
	modal.display({ title: 'Boxscast', content })
	return (status: Status, pairing: boolean) => {
		const enabled = status !== 'Off' && status !== 'Disconnected'
		label.textContent = 'Playback sharing · ' + status
		connect.textContent = enabled ? 'Disconnect' : 'Connect'
		open.textContent = pairing ? 'Opening…' : 'Open Dashboard'
		open.disabled = pairing || (enabled && status !== 'Connected')
		open.style.opacity = open.disabled ? '0.5' : '1'
	}
}
