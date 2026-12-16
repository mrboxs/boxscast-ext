import { defineEnv } from 'void/env'
import { z } from 'zod'
import { localPort } from './shared/local.ts'

export default defineEnv({
	VITE_BOXSCAST_LOCAL_PORT: localPort,
	BOXSCAST_RECOVERY_KEY_V1: z.string().regex(/^[a-f0-9]{64}$/i),
})
