import { IconBrandSpotify, IconPlugConnectedX } from '@tabler/icons-react'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import type { Access } from '../hooks/use-dashboard-connection'

export function ConnectionStatus({
	access,
	connected,
}: {
	access: Access
	connected: boolean
}) {
	const online = access === 'Connected'
	return (
		<Badge variant="outline" className="h-7 gap-1.5 px-2.5">
			{online && connected ? (
				<IconBrandSpotify className="text-brand" data-icon="inline-start" />
			) : (
				<IconPlugConnectedX data-icon="inline-start" />
			)}
			{online ? (connected ? 'Spotify connected' : 'Spotify offline') : access}
		</Badge>
	)
}

const titles = {
	Reconnecting: 'Connection interrupted',
	'Pairing failed': 'Could not reach Boxscast',
	Expired: 'Your link or session expired',
	'Signed out': 'Signed out',
	'Not paired': 'Connect through Spotify',
}

export function ConnectionAlert({ access }: { access: keyof typeof titles }) {
	return (
		<Alert>
			<AlertTitle>{titles[access]}</AlertTitle>
			<AlertDescription>
				{access === 'Reconnecting'
					? 'Reconnecting automatically. Unsaved changes stay in this tab.'
					: 'In Spotify, open Profile → Boxscast, choose Connect, then Open Dashboard. Changes in this preview stay in this tab.'}
			</AlertDescription>
		</Alert>
	)
}
