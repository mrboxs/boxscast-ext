import { useEffect, useRef, useState } from 'react'
import './dashboard.css'
import './components/overlay/overlay.css'
import { post } from './dashboard-session'
import {
	IconCopy,
	IconLink,
	IconRefresh,
	IconBrandSpotify,
	IconCheck,
	IconPlugConnectedX,
} from '@tabler/icons-react'
import { defaults, type Appearance } from '@boxscast/shared/appearance'
import { displayLifetime } from '@boxscast/shared/playback'
import { createSync, type SyncState } from './dashboard-sync'
import { BrandLogo } from './components/BrandLogo'
import { AppearanceControls } from './components/AppearanceControls'
import { OverlayPreview } from './components/OverlayPreview'
import { useCover } from './components/overlay/use-cover'
import { ConfirmAction } from './components/ConfirmAction'
import { Button } from './components/ui/button'
import { Badge } from './components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from './components/ui/card'
import { Alert, AlertTitle, AlertDescription } from './components/ui/alert'
import { Skeleton } from './components/ui/skeleton'
import { joinRoom } from '@boxscast/shared/connection'
import type { Track } from '@boxscast/shared/protocol'
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from './components/ui/input-group'
import { AlertDialogTrigger } from './components/ui/alert-dialog'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from './components/ui/tooltip'

type UrlAction = 'copy' | 'reset'
type Action = UrlAction | 'logout' | 'revokeAll'
type Notice = { action: Action; message: string; copied?: boolean }

type Access =
	| 'Connecting'
	| 'Connected'
	| 'Reconnecting'
	| 'Not paired'
	| 'Expired'
	| 'Signed out'
	| 'Pairing failed'
async function ticket(id: string) {
	const response = await post(id, { action: 'ticket' })
	if (response.status === 401) return null
	if (!response.ok) throw new Error('Ticket unavailable')
	const data: unknown = await response.json()
	if (
		data &&
		typeof data === 'object' &&
		'ticket' in data &&
		typeof data.ticket === 'string'
	) {
		return data.ticket
	}
	return null
}

export default function Dashboard({
	pairing,
}: {
	pairing: Promise<string | null>
}) {
	const [access, setAccess] = useState<Access>('Connecting')
	const [connected, setConnected] = useState(false)
	const [track, setTrack] = useState<Track | null>(null)
	const cover = useCover(track?.artworkId)
	const [notice, setNotice] = useState<Notice>()
	const [tooltip, setTooltip] = useState<UrlAction>()
	const isCopied = notice?.copied
	function notify(action: Action, message: string, copied = false) {
		setNotice({ action, message, copied })
		setTooltip(action === 'copy' || action === 'reset' ? action : undefined)
	}

	useEffect(() => {
		if (!notice) return
		const timer = setTimeout(
			() => {
				setNotice(undefined)
				setTooltip((current) =>
					current === notice.action ? undefined : current
				)
			},
			notice.copied ? 2000 : 5000
		)
		return () => clearTimeout(timer)
	}, [notice])
	const [state, render] = useState<SyncState>({
		appearance: defaults,
		status: 'Loading',
	})
	const socket = useRef<ReturnType<typeof joinRoom> | null>(null)
	const editor = useRef<ReturnType<typeof createSync> | null>(null)
	const online = access === 'Connected'
	const previewOnly = !online && access !== 'Reconnecting'
	useEffect(() => {
		const sync = createSync(
			(update) => socket.current?.save(update) ?? false,
			render,
			() => socket.current?.reconnect()
		)
		editor.current = sync
		let disposed = false
		let expiry: ReturnType<typeof setTimeout> | undefined
		function clearPlayback() {
			clearTimeout(expiry)
			setTrack(null)
			setConnected(false)
		}
		void pairing.then((id) => {
			if (disposed) return
			if (!id) return setAccess('Not paired')
			if (id === 'expired') return setAccess('Expired')
			if (id === 'failed') return setAccess('Pairing failed')
			socket.current = joinRoom({
				id,
				origin: location.origin,
				role: 'editor',
				ticket: () => ticket(id),
				disconnected(terminal) {
					clearPlayback()
					sync.interrupt()
					setNotice(undefined)
					setTooltip(undefined)
					setAccess(terminal ? 'Expired' : 'Reconnecting')
				},
				message(event) {
					sync.message(event)
					if (event.type === 'config.snapshot') setAccess('Connected')
					if (event.type === 'publisher.status') {
						if (event.connected) setConnected(true)
						else clearPlayback()
					}
					if (event.type === 'playback') {
						clearTimeout(expiry)
						const current = event.track
						if (current?.playing) {
							const ms = displayLifetime(current, event.ageMs ?? 0, 0)
							if (ms !== null) {
								expiry = setTimeout(() => setTrack(null), Math.max(ms, 0))
							}
						}
						setTrack(
							current && {
								...current,
								updatedAt:
									Date.now() - (current.playing ? 0 : (event.pausedForMs ?? 0)),
							}
						)
					}
					if (event.type === 'viewer.changed') {
						notify('reset', 'OBS URL changed. Copy the new URL into OBS.')
					}
				},
			})
		})
		return () => {
			disposed = true
			clearTimeout(expiry)
			socket.current?.close()
			sync.dispose()
		}
	}, [pairing])

	function edit(patch: Partial<Appearance>) {
		if (previewOnly) {
			render((previous) => ({
				...previous,
				appearance: { ...previous.appearance, ...patch },
			}))
		} else editor.current?.edit(patch)
	}

	async function copyUrl() {
		const url = manage('copy')
		try {
			if (typeof ClipboardItem !== 'undefined') {
				// WebKit needs the write to start during the click, before the fetch resolves.
				const text = url.then((value) => {
					if (!value) throw new Error('URL unavailable')
					return new Blob([value], { type: 'text/plain' })
				})
				await navigator.clipboard.write([
					new ClipboardItem({ 'text/plain': text }),
				])
			} else {
				const value = await url
				if (!value) return
				await navigator.clipboard.writeText(value)
			}
			notify('copy', 'OBS URL copied.', true)
		} catch {
			if (await url) {
				notify('copy', 'Copy failed. Check your browser permissions.')
			}
		}
	}

	async function manage(action: Action) {
		try {
			const id = await pairing
			if (!id || !online) return
			const response = await post(
				id,
				action === 'reset' ? { action, confirm: true } : { action }
			)
			if (
				response.status === 401 ||
				(response.ok && (action === 'logout' || action === 'revokeAll'))
			) {
				socket.current?.close()
				editor.current?.dispose()
				setTrack(null)
				setAccess(response.status === 401 ? 'Expired' : 'Signed out')
				setNotice(undefined)
				setTooltip(undefined)

				return
			}
			if (response.status === 409) {
				return notify(
					action,
					'URL unavailable. Pair from the original extension or reset the link.'
				)
			}
			if (response.status === 429) {
				return notify(action, 'Wait a few seconds and try again.')
			}
			if (!response.ok) throw new Error('Action failed')
			if (action === 'copy') {
				const data: unknown = await response.json()
				if (
					!data ||
					typeof data !== 'object' ||
					!('url' in data) ||
					typeof data.url !== 'string'
				) {
					throw new Error('URL unavailable')
				}
				return data.url
			}
		} catch {
			notify(
				action,
				'Action failed. Check your connection and browser permissions.'
			)
		}
	}
	function tooltipProps(action: UrlAction) {
		return {
			open: tooltip === action,
			onOpenChange(open: boolean) {
				setTooltip((current) =>
					open ? action : current === action ? undefined : current
				)
			},
		}
	}

	const obs = online && (
		<Card className="order-last min-w-0 sm:[--card-spacing:--spacing(5)] lg:order-0">
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<IconLink className="size-5 text-muted-foreground" />
					OBS Browser Source
				</CardTitle>
			</CardHeader>
			<CardContent>
				<InputGroup className="h-10" aria-label="OBS Browser Source">
					<InputGroupInput
						aria-label="Private OBS URL"
						placeholder={location.origin + '/overlay/••••••••'}
						readOnly
					/>
					<InputGroupAddon align="inline-end" className="gap-1">
						<Tooltip {...tooltipProps('copy')}>
							<TooltipTrigger
								render={<InputGroupButton size="icon-sm" />}
								aria-label="Copy OBS URL"
								onClick={() => void copyUrl()}
							>
								{isCopied ? <IconCheck /> : <IconCopy />}
							</TooltipTrigger>
							<TooltipContent>
								{notice?.action === 'copy'
									? notice.message
									: 'Copy OBS URL. Keep it private. Anyone with the link can see your playback.'}
							</TooltipContent>
						</Tooltip>
						<ConfirmAction
							label="Reset URL"
							description="The current link will stop working immediately. Replace it in every OBS source."
							confirm={() => void manage('reset')}
							trigger={
								<Tooltip {...tooltipProps('reset')}>
									<TooltipTrigger
										render={
											<AlertDialogTrigger
												render={<InputGroupButton size="icon-sm" />}
											/>
										}
										aria-label="Reset URL"
									>
										<IconRefresh />
									</TooltipTrigger>
									<TooltipContent>
										{notice?.action === 'reset'
											? notice.message
											: 'Reset URL. The current link will stop working.'}
									</TooltipContent>
								</Tooltip>
							}
						/>
					</InputGroupAddon>
				</InputGroup>
				<output className="sr-only">{notice?.message}</output>
			</CardContent>
		</Card>
	)
	const problem = state.status === 'Conflict' || state.status === 'Sync failed'
	return (
		<div className="dashboard min-h-dvh bg-background">
			<header className="border-b bg-background">
				<div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
					<BrandLogo />
					<Badge variant="outline" className="h-7 gap-1.5 px-2.5">
						{online && connected ? (
							<IconBrandSpotify
								className="text-brand"
								data-icon="inline-start"
							/>
						) : (
							<IconPlugConnectedX data-icon="inline-start" />
						)}
						{online
							? connected
								? 'Spotify connected'
								: 'Spotify offline'
							: access}
					</Badge>
				</div>
			</header>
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
								: previewOnly
									? 'Preview only'
									: 'Reconnecting…'}
					</output>
				</div>
				{access === 'Connecting' ? (
					<Skeleton className="h-80 w-full" />
				) : (
					<>
						{!online && (
							<Alert>
								<AlertTitle>
									{access === 'Reconnecting'
										? 'Connection interrupted'
										: access === 'Pairing failed'
											? 'Could not reach Boxscast'
											: access === 'Expired'
												? 'Your link or session expired'
												: access === 'Signed out'
													? 'Signed out'
													: 'Connect through Spotify'}
								</AlertTitle>
								<AlertDescription>
									{access === 'Reconnecting'
										? 'Reconnecting automatically. Unsaved changes stay in this tab.'
										: 'In Spotify, open Profile → Boxscast, choose Connect, then Open Dashboard. Changes in this preview stay in this tab.'}
								</AlertDescription>
							</Alert>
						)}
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
									<Button size="sm" onClick={() => editor.current?.retry()}>
										{state.status === 'Conflict' ? 'Use my changes' : 'Retry'}
									</Button>
									<Button
										size="sm"
										variant="outline"
										onClick={() => editor.current?.discard()}
									>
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
								{obs}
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
					{online && (
						<div className="flex flex-wrap items-center gap-2 max-sm:-ml-2 max-sm:w-full">
							{(notice?.action === 'logout' ||
								notice?.action === 'revokeAll') && (
								<span>{notice.message}</span>
							)}
							<Button
								variant="ghost"
								size="sm"
								onClick={() => void manage('logout')}
							>
								Sign out
							</Button>
							<ConfirmAction
								label="Sign out all browsers"
								description="All paired browsers will lose access, including this one. Your OBS link will keep working."
								confirm={() => void manage('revokeAll')}
							/>
						</div>
					)}
				</footer>
			</main>
		</div>
	)
}
