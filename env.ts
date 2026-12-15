import { defineEnv, string } from 'void/env'

export default defineEnv({
	BOXSCAST_RECOVERY_KEY_V1: string().optional(),
})
