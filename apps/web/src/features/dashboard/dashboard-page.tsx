import './dashboard.css'
import '@/components/overlay/overlay.css'
import { IconCheck } from '@tabler/icons-react'
import { useCover } from '@/components/overlay/use-cover'
import { Button } from '@/components/ui/button'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { AppearanceControls } from '../appearance/appearance-controls'
import { DashboardHeader } from './components/dashboard-header'
import { ConnectionAlert } from './components/connection-status'
import { ObsUrlControls } from './components/obs-url-controls'
import { OverlayPreview } from './components/overlay-preview'
import { SessionControls } from './components/session-controls'
import { useDashboardConnection } from './hooks/use-dashboard-connection'
import type { Pairing } from './dashboard-session'

export default function DashboardPage({ pairing }: { pairing: Pairing }) {
	const { access, connected, track, state, edit, retry, discard, actions } =
		useDashboardConnection(pairing)
	const cover = useCover(track?.artworkId)
	const online = access === 'Connected'
	const problem = state.status === 'Conflict' || state.status === 'Sync failed'
	return (
		<div className="dashboard min-h-dvh bg-background">
			<DashboardHeader access={access} connected={connected} />
			<main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-6 sm:px-8 sm:py-9">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Overlay settings
					</h1>
					<output className="flex items-center gap-1 text-sm text-muted-foreground">
						{online && state.status === 'Saved' && (
							<IconCheck className="size-4" />
						)}
						{online
							? state.status
							: access === 'Connecting'
								? 'Loading…'
								: access === 'Reconnecting'
									? 'Reconnecting…'
									: 'Preview only'}
					</output>
				</div>
				{access === 'Connecting' ? (
					<Skeleton className="h-80 w-full" />
				) : (
					<>
						{!online && <ConnectionAlert access={access} />}
						{online && problem && (
							<Alert>
								<AlertTitle>
									{state.status === 'Conflict'
										? 'The saved overlay changed'
										: 'Sync failed'}
								</AlertTitle>
								<AlertDescription>
									Your edits are still visible here. Choose which version to
									use.
								</AlertDescription>
								<div className="mt-2 flex flex-wrap gap-2">
									<Button size="sm" onClick={retry}>
										{state.status === 'Conflict' ? 'Use my changes' : 'Retry'}
									</Button>
									<Button size="sm" variant="outline" onClick={discard}>
										Use saved version
									</Button>
								</div>
							</Alert>
						)}
						<div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
							<div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
								<OverlayPreview
									cover={cover}
									track={track}
									appearance={state.appearance}
								/>
								{online && <ObsUrlControls actions={actions} />}
							</div>
							<AppearanceControls
								colors={cover?.colors}
								appearance={state.appearance}
								edit={edit}
							/>
						</div>
					</>
				)}
				<footer className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t pt-4 text-sm text-muted-foreground">
					<a href="/privacy" className="hover:text-foreground hover:underline">
						Privacy policy
					</a>
					<a
						href="/licenses"
						className="mr-auto hover:text-foreground hover:underline"
					>
						Licenses
					</a>
					{online && <SessionControls actions={actions} />}
				</footer>
			</main>
		</div>
	)
}
