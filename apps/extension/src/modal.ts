import { version } from '../../../package.json'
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

const indicators = {
	Off: 'var(--spice-subtext, #b3b3b3)',
	Connecting: 'var(--text-warning, #ffbf47)',
	Reconnecting: 'var(--text-warning, #ffbf47)',
	Connected: 'var(--spice-button, #1ed760)',
	Disconnected: 'var(--text-negative, #ff827f)',
}

export function updateMenu(item: Spicetify.Menu.Item, status: Status) {
	// Newer Spicetify menus expose a trailing icon independently of the logo.
	if ('trailingIcon' in item) {
		if ('children' in item) item.children = 'Boxscast · ' + status
		item.trailingIcon = `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4" fill="${indicators[status]}"/></svg>`
	} else {
		item.setState(status === 'Connected')
	}
}

function setText(element: HTMLElement, text: string) {
	if (element.textContent !== text) element.textContent = text
}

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
	const row = document.createElement('div')
	row.className = 'boxscast-status'
	const label = document.createElement('span')
	label.setAttribute('role', 'status')
	// Keep frequently changing playback details outside the live region.
	const track = document.createElement('span')
	row.appendChild(label)
	row.appendChild(track)
	details.appendChild(title)
	details.appendChild(row)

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
	const installed = document.createElement('a')
	installed.href = 'https://github.com/mrboxs/boxscast-ext/releases'
	installed.target = '_blank'
	installed.rel = 'noopener noreferrer'
	installed.textContent = 'v' + version
	installed.setAttribute(
		'aria-label',
		'Boxscast v' + version + ' · View releases on GitHub'
	)
	footer.appendChild(installed)
	if (new URL(origin).hostname === '127.0.0.1') {
		const badge = document.createElement('span')
		badge.textContent = 'Local'
		footer.appendChild(badge)
	}
	const update = document.createElement('a')
	update.href = installed.href + '/latest'
	update.target = '_blank'
	update.rel = 'noopener noreferrer'
	update.hidden = true
	footer.appendChild(update)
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
		error: string,
		release?: string,
		readyToOpen = false
	) => {
		update.hidden = !release
		setText(update, release ? 'Update available · v' + release + ' ↗' : '')
		const busy = status === 'Connecting' || status === 'Reconnecting'
		content.setAttribute('data-status', status)
		setText(label, status)
		setText(track, status === 'Connected' ? ' · ' + playback : '')
		setText(connect, actions[status])
		setText(open, pairing ? 'Opening…' : 'Open Dashboard')
		open.setAttribute('aria-busy', String(pairing))
		open.setAttribute('aria-disabled', String(pairing || busy))
		hint.setAttribute('data-error', String(!!error))
		setText(
			hint,
			error ||
				(pairing
					? 'Opening the dashboard…'
					: readyToOpen
						? 'Your link is ready. Select Open Dashboard again to continue.'
						: '') ||
				(status === 'Connected'
					? 'Customize your overlay and copy your OBS link in the dashboard.'
					: busy
						? 'Waiting for a connection to Boxscast…'
						: 'Connect to share track details with OBS. Audio stays in Spotify.')
		)
	}
}
