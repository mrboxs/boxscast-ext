import { defineScheduled } from 'void'
import { getRoom } from 'void/ws/server'
import { indexId } from '../server/retention'

export const cron = '*/15 * * * *'

export default defineScheduled(async (controller) => {
	const now = Math.min(controller.scheduledTime, Date.now())
	const index = getRoom('/rooms/[id]', { params: { id: indexId } }).actions
	const due = await index.due(now)
	// Only acknowledge completed checks. Failed RPCs remain due for retry.
	const results = await Promise.allSettled(
		due.map(async ([key, id]) => {
			if (id.startsWith('editors:')) {
				const next = await getRoom('/rooms/[id]', {
					params: { id: id.slice(8) },
				}).actions.expireEditors()
				return { key, id, next }
			}
			const next = await getRoom('/rooms/[id]', {
				params: { id },
			}).actions.expire(now)
			return { key, id, next }
		})
	)
	const checked = results.flatMap((result) =>
		result.status === 'fulfilled' ? [result.value] : []
	)
	if (checked.length > 0) await index.finish(checked)
	const failed = results.find((result) => result.status === 'rejected')
	if (failed) throw failed.reason
})
