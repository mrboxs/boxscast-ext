import project from '../../../LICENSE?raw'
import inter from '@notices/@fontsource-variable/inter/LICENSE?raw'
import jersey from '@notices/@fontsource/jersey-10/LICENSE?raw'
import tailwind from '@notices/tailwindcss/LICENSE?raw'
import animations from '@notices/tw-animate-css/LICENSE?raw'
import shadcn from '@notices/shadcn/LICENSE.md?raw'

// Vite lists bundled JavaScript separately from fonts and CSS.
export function licenses(url: string) {
	return [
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
			? 'Run vp run build to generate third-party-licenses.txt.'
			: new URL('/third-party-licenses.txt', url).href,
	].join('\n\n')
}
