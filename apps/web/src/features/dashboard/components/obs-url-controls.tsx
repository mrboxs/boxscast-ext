import { IconCopy, IconLink, IconRefresh, IconCheck } from '@tabler/icons-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from '@/components/ui/input-group'
import { AlertDialogTrigger } from '@/components/ui/alert-dialog'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { ConfirmAction } from './confirm-action'
import type { DashboardActions } from '../hooks/use-dashboard-actions'

async function writeItem(text: Promise<Blob>) {
	await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])
}

export function ObsUrlControls({ actions }: { actions: DashboardActions }) {
	const { manage, notify, notice, tooltipProps } = actions
	const isCopied = notice?.copied
	async function copyUrl() {
		const url = manage('copy')
		try {
			if (
				typeof ClipboardItem !== 'undefined' &&
				typeof navigator.clipboard.write === 'function'
			) {
				// WebKit needs the write to start during the click, before the fetch resolves.
				const text = url.then((value) => {
					if (!value) throw new Error('URL unavailable')
					return new Blob([value], { type: 'text/plain' })
				})
				// A denied write can reject before the browser reads the promised blob.
				await Promise.all([text, writeItem(text)])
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
	return (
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
}
