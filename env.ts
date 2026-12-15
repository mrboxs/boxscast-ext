import { defineEnv, string } from 'void/env'
import { localPort } from './shared/local.ts'

export default defineEnv({
	VITE_BOXSCAST_LOCAL_PORT: localPort,
	BOXSCAST_RECOVERY_KEY_V1: string().optional(),
})
