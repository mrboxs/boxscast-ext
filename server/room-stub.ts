import { env } from 'cloudflare:workers'
import type { RoomsIdWs } from './room-object'

// The original namespace uses this prefix for both rooms and the expiry index.
export const roomPrefix = 'id='

export function getRoom(id: string): DurableObjectStub<RoomsIdWs> {
	return env.RoomsIdWs.getByName(roomPrefix + id)
}
