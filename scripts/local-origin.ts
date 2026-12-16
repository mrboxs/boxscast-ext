import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { localPort } from '../shared/local.ts'

export function localServer() {
	const port = localPort.parse(
		process.env.VITE_BOXSCAST_LOCAL_PORT ??
			(existsSync('.env')
				? parseEnv(readFileSync('.env', 'utf8')).VITE_BOXSCAST_LOCAL_PORT
				: undefined)
	)
	const host = '127.0.0.1'
	return { host, port, origin: new URL('http://' + host + ':' + port).origin }
}
