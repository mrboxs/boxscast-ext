import { createFileRoute, useHydrated } from '@tanstack/react-router'
import { useState } from 'react'
import icon from '../../../../brand/web/favicon.svg?no-inline'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/')({
	component: function WorkerCheck() {
		const hydrated = useHydrated()
		const [result, setResult] = useState('')
		async function check() {
			try {
				const response = await fetch('/start/check', {
					method: 'POST',
					body: 'Boxscast',
				})
				if (response.status === 202 && (await response.text()) === 'Boxscast') {
					setResult('Website Worker connected')
					return
				}
			} catch {
				// A disconnected Worker may fail before returning an HTTP response.
			}
			setResult('Website Worker unavailable')
		}
		return (
			<main className="grid min-h-dvh place-content-center justify-items-center gap-4 bg-background">
				<img src={icon} width="48" height="48" alt="" />
				<h1 className="text-2xl font-semibold">Boxscast Worker check</h1>
				<Button disabled={!hydrated} onClick={check}>
					Check connection
				</Button>
				<output className="min-h-6 text-sm text-muted-foreground">
					{result}
				</output>
			</main>
		)
	},
})
