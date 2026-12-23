import { Button } from '@/components/ui/button'
import { ConfirmAction } from './confirm-action'
import type { DashboardActions } from '../hooks/use-dashboard-actions'

export function SessionControls({ actions }: { actions: DashboardActions }) {
	const { manage, notice } = actions
	return (
		<div className="flex flex-wrap items-center gap-2 max-sm:-ml-2 max-sm:w-full">
			{(notice?.action === 'logout' || notice?.action === 'revokeAll') && (
				<span>{notice.message}</span>
			)}
			<Button variant="ghost" size="sm" onClick={() => void manage('logout')}>
				Sign out
			</Button>
			<ConfirmAction
				label="Sign out all browsers"
				description="All paired browsers will lose access, including this one. Your OBS link will keep working."
				confirm={() => void manage('revokeAll')}
			/>
		</div>
	)
}
