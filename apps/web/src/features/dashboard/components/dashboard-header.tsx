import { BrandLogo } from '@/components/BrandLogo'
import { ConnectionStatus } from './connection-status'
import type { Access } from '../hooks/use-dashboard-connection'

export function DashboardHeader({
	access,
	connected,
}: {
	access: Access
	connected: boolean
}) {
	return (
		<header className="border-b bg-background">
			<div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
				<BrandLogo />
				<ConnectionStatus access={access} connected={connected} />
			</div>
		</header>
	)
}
