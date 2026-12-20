import { lazyPlugins } from 'vite-plus'
import { voidPlugin } from 'void'
import { localServer } from '../../scripts/local-origin.ts'

const { host, port } = localServer()

export const backend = {
	server: { host, port, strictPort: true },
	plugins: lazyPlugins(() => [voidPlugin()]),
}
