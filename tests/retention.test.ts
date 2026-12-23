import { getRoom } from 'void/ws/server'
import sweep from '../apps/backend/crons/rooms'
import { expect, it, vi } from 'vite-plus/test'
import room from '../apps/backend/routes/rooms/[id].ws'
import { retentionMs } from '../apps/backend/server/retention'

vi.mock('void/ws/server', () => ({ getRoom: vi.fn() }))

const actions = room.actions
if (!actions) throw new Error('Missing room actions')

function fixture(
	deadline: number | undefined,
	role?: string,
	expiresAt?: number
) {
	const deleteAll = vi.fn()
	const context = {
		storage: { get: () => Promise.resolve(deadline), deleteAll },
		room: {
			getConnections: () => (role ? [{ state: { role, expiresAt } }] : []),
		},
	} as unknown as Parameters<NonNullable<typeof room.actions>['expire']>[0]
	return { context, deleteAll }
}

it.each(['publisher', 'viewer', 'editor'])(
	'keeps a connected %s past the deadline',
	async (role) => {
		const { context, deleteAll } = fixture(100, role, 120)
		expect(await actions.expire(context, 101)).toBe(101 + retentionMs)
		expect(deleteAll).not.toHaveBeenCalled()
	}
)

it('rechecks the current deadline before deleting an unused room', async () => {
	const { context, deleteAll } = fixture(200)
	expect(await actions.expire(context, 100)).toBe(200)
	expect(deleteAll).not.toHaveBeenCalled()
	expect(await actions.expire(context, 200)).toBeNull()
	expect(deleteAll).toHaveBeenCalledOnce()
})

it('leaves unindexed rooms alone and retires already cleared entries', async () => {
	const { context, deleteAll } = fixture(undefined)
	expect(await actions.expire(context, 200)).toBeNull()
	expect(deleteAll).not.toHaveBeenCalled()
})

it('finishes successful room and editor checks when one cleanup RPC fails', async () => {
	const finish = vi.fn()
	const due = () =>
		Promise.resolve([
			['a', 'busy'],
			['b', 'idle'],
			['c', 'editors:live'],
		])
	const expire = vi
		.fn()
		.mockRejectedValueOnce(new Error('Room unavailable'))
		.mockResolvedValueOnce(null)
	const expireEditors = () => Promise.resolve(500)
	const get = vi.mocked(getRoom)
	get.mockReturnValue({
		actions: { due, finish, expire, expireEditors },
	})
	const args = [{ scheduledTime: 100 }, {}, {}] as unknown as Parameters<
		typeof sweep
	>
	await expect(sweep(...args)).rejects.toThrow()
	expect(finish).toHaveBeenCalledWith([
		{ key: 'b', id: 'idle', next: null },
		{ key: 'c', id: 'editors:live', next: 500 },
	])
})
