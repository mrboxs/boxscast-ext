import { TanStackDevtools } from '@tanstack/react-devtools'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'

export default function Devtools() {
	// The panel reads its settings from storage during initialization.
	try {
		window.localStorage.getItem('theme')
	} catch {
		return null
	}
	return (
		<TanStackDevtools
			config={{ position: 'bottom-right' }}
			eventBusConfig={{ connectToServerBus: false }}
			plugins={[
				{ name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel /> },
			]}
		/>
	)
}
