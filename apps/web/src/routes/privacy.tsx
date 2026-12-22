import { createFileRoute } from '@tanstack/react-router'
import policy from '../../../../PRIVACY.md?raw'

// PRIVACY.md contains headings, paragraphs and bare HTTPS links.
const blocks = policy.trim().split(/\r?\n\r?\n/)

export const Route = createFileRoute('/privacy')({
	head: () => ({ meta: [{ title: 'Boxscast privacy policy' }] }),
	component: function Privacy() {
		return (
			<main className="policy">
				{blocks.map((block) => {
					if (block.startsWith('# ')) {
						return <h1 key={block}>{block.slice(2)}</h1>
					}
					if (block.startsWith('## ')) {
						return <h2 key={block}>{block.slice(3)}</h2>
					}
					return (
						<p key={block}>
							{block.split(/(https:\/\/[\w./-]+[\w/-])/g).map((part) =>
								part.startsWith('https://') ? (
									<a key={part} href={part}>
										{part}
									</a>
								) : (
									part
								)
							)}
						</p>
					)
				})}
			</main>
		)
	},
})
