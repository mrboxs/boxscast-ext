import { getRoom } from 'void/ws/server'

// Non-UUID address reserved for server actions. Public upgrades require UUIDs.
export const indexId = 'room-expiry'
export const retentionMs = 90 * 86400000

export function dueKey(id: string, at: number) {
	return 'due:' + String(at).padStart(13, '0') + ':' + id
}

export async function registerRoom(id: string, at: number): Promise<void> {
	await getRoom('/rooms/[id]', { params: { id: indexId } }).actions.schedule(
		id,
		at
	)
}
