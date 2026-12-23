import { defineConfig } from 'void/config'

export default defineConfig({
	cloudflare: {
		name:
			process.env.BOXSCAST_WEB_STAGE === 'staging'
				? 'boxscast-web-staging'
				: 'boxscast-web',
		workers_dev: false,
		preview_urls: false,
		routes: [],
	},
	worker: { compatibility_date: '2026-03-24' },
})
