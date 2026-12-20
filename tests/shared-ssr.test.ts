import { expect, it, vi } from 'vite-plus/test'

it('loads playback and validates a publisher message on the server without opening a socket', async () => {
	const socket = vi.fn()
	vi.stubGlobal('WebSocket', socket)
	try {
		const { createBroadcastState } = await import('@boxscast/shared/playback')
		const { clientMessage } = await import('@boxscast/shared/protocol')
		const publish = createBroadcastState()
		const clear = { type: 'playback', sequence: 1, track: publish(null, true) }
		expect(clientMessage.parse(clear)).toEqual(clear)
		expect(socket).not.toHaveBeenCalled()
	} finally {
		vi.unstubAllGlobals()
	}
})
