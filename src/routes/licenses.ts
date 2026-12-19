import { createFileRoute } from '@tanstack/react-router'
import project from '../../LICENSE?raw'
import inter from '@fontsource-variable/inter/LICENSE?raw'
import jersey from '@fontsource/jersey-10/LICENSE?raw'
import tailwind from '../../node_modules/tailwindcss/LICENSE?raw'
import animations from '../../node_modules/tw-animate-css/LICENSE?raw'
import shadcn from '../../node_modules/shadcn/LICENSE.md?raw'

// Vite lists bundled JavaScript dependencies separately from fonts and CSS.
export const Route = createFileRoute('/licenses')({
	server: {
		handlers: {
			GET: ({ request }) =>
				new Response(
					[
						'Boxscast',
						project,
						'Inter',
						inter,
						'Jersey 10',
						jersey,
						'Tailwind CSS',
						tailwind,
						'tw-animate-css',
						animations,
						'shadcn',
						shadcn,
						'Bundled JavaScript licenses',
						import.meta.env.DEV
							? 'Run vp run build to generate dist/client/third-party-licenses.txt.'
							: new URL('/third-party-licenses.txt', request.url).href,
					].join('\n\n')
				),
		},
	},
})
