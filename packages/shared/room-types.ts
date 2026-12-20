import type { z } from 'zod'
import type { clientMessage, ServerMessage } from '../../shared/protocol'

// The generated server map also imports room actions, storage and bindings.
// Browsers only need the path, parameters and the two existing wire schemas.
export type ClientRoom = {
	params: { id: string }
	client: z.input<typeof clientMessage>
	server: ServerMessage
}
