import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { localPort } from '@boxscast/shared/local'

export function localServer() {
	const envFile = resolve(import.meta.dirname, '../.env')
	const port = localPort.parse(
		process.env.VITE_BOXSCAST_LOCAL_PORT ??
			(existsSync(envFile)
				? parseEnv(readFileSync(envFile, 'utf8')).VITE_BOXSCAST_LOCAL_PORT
				: undefined)
	)
	const host = '127.0.0.1'
	return { host, port, origin: new URL('http://' + host + ':' + port).origin }
}

export function secondaryPort() {
	return localServer().port === 5174 ? 5175 : 5174
}
