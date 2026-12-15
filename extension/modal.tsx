import { createRoot } from 'react-dom/client'
import overlayCss from '../src/components/overlay/overlay.css?raw'
import settingsCss from './settings.css?raw'
import { Settings, type Controls } from './settings'

export function showSettings(
	modal: typeof globalThis.Spicetify.PopupModal,
	controls: () => Controls
) {
	const host = document.createElement('div')
	const shadow = host.attachShadow({ mode: 'open' })
	const styles = document.createElement('style')
	styles.textContent = overlayCss + '\n' + settingsCss
	const mount = document.createElement('div')
	shadow.append(styles, mount)
	const root = createRoot(mount)
	modal.display({ title: 'Boxscast', content: host, isLarge: true })
	function refresh() {
		root.render(<Settings {...controls()} />)
	}
	refresh()
	const observer = new MutationObserver(() => {
		if (host.isConnected) return
		observer.disconnect()
		root.unmount()
	})
	observer.observe(document.body, { childList: true })
	const popup = host.closest('generic-modal')
	if (popup) observer.observe(popup, { childList: true, subtree: true })
	return () => {
		if (host.isConnected) refresh()
	}
}
