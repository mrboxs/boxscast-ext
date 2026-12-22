import { defineConfig } from 'void/config'

export default defineConfig({
	cloudflare: {
		name: 'boxscast-web',
		workers_dev: false,
		preview_urls: false,
		routes: [],
	},
	worker: { compatibility_date: '2026-03-24' },
})
