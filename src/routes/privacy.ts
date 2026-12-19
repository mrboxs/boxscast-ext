import { createFileRoute } from '@tanstack/react-router'
import policy from '../../PRIVACY.md?raw'

// The policy uses only headings, paragraphs and plain HTTPS links.
const content = policy
	.trim()
	.split(/\r?\n\r?\n/)
	.map((block) => {
		const tag = block.startsWith('# ')
			? 'h1'
			: block.startsWith('## ')
				? 'h2'
				: 'p'
		const text = block
			.replace(/^#{1,2} /, '')
			.replaceAll('&', '&amp;')
			.replaceAll('<', '&lt;')
			.replaceAll('>', '&gt;')
			.replace(/https:\/\/[\w./-]+[\w/-]/g, '<a href="$&">$&</a>')
		return `<${tag}>${text}</${tag}>`
	})
	.join('\n')

export const Route = createFileRoute('/privacy')({
	server: {
		handlers: {
			GET: () =>
				new Response(
					`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="/favicon.ico">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<title>Boxscast privacy policy</title>
<style>
body { color-scheme: light dark; background: Canvas; color: CanvasText; margin: auto; padding: 2rem 1.25rem; max-width: 68ch; font: 1rem/1.65 system-ui, sans-serif; overflow-wrap: anywhere }
h1, h2 { line-height: 1.25; letter-spacing: -.025em }
h2 { margin-top: 2em; font-size: 1.3rem }
a { text-underline-offset: .18em }
</style>
</head>
<body><main>${content}</main></body>
</html>`,
					{ headers: { 'Content-Type': 'text/html; charset=utf-8' } }
				),
		},
	},
})
