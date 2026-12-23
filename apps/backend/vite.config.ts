import { resolve } from 'node:path'
import {
	defineConfig,
	lazyPlugins,
	type HttpProxy,
	type Plugin,
} from 'vite-plus'
import { voidPlugin } from 'void'
import { localServer, secondaryPort } from '../../scripts/local-origin.ts'
import { repoRoot, website } from '../../scripts/v1-website.ts'

const { host, port } = localServer()

function startDevProxy(): Plugin {
	let proxy: HttpProxy.ProxyServer
	// Forward Start's pages, assets and HMR, leaving native routes on Void.
	const websitePath = /^\/(?!(?:api|rooms)(?:[/?]|$))/
	return {
		name: 'boxscast:start-dev',
		apply: (_, env) => env.command === 'serve' && env.mode === 'start',
		enforce: 'pre',
		config: () => ({
			server: {
				proxy: {
					[websitePath.source]: {
						target: 'http://' + host + ':' + secondaryPort(),
						ws: true,
						configure(server) {
							proxy = server
						},
					},
				},
			},
		}),
		configureServer(server) {
			// Void handles POSTs before Vite's built-in proxy. Forward HTTP early
			// and let Vite proxy only the matching HMR upgrades.
			server.middlewares.use((req, res, next) => {
				if (req.url && websitePath.test(req.url)) return proxy.web(req, res)
				next()
			})
		},
	}
}

export default defineConfig({
	...website,
	server: { host, port, strictPort: true },
	plugins: [
		...website.plugins,
		startDevProxy(),
		lazyPlugins(() => [
			voidPlugin({
				persistTo: resolve(repoRoot, '.void'),
				remoteBindings: false,
			}),
		]),
	],
	devtools: false,
})
