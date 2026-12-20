import type { ClientRoom } from '@boxscast/shared/room-types'
import type { WebSocketRouteMap } from 'void/routes'
import type { z } from 'zod'
import type room from '../../routes/rooms/[id].ws'

// Void 1.15 generates the client field with its HTTP validator-map helper.
// Check outbound messages against the room's actual Zod input as well.
type Generated = Pick<WebSocketRouteMap['/rooms/[id]'], keyof ClientRoom>
type Worker = Generated & { client: z.input<typeof room.messages.client> }
type Check<A extends B, B> = A
export type SentToWorker = Check<ClientRoom, Worker>
export type ReceivedByClient = Check<Worker, ClientRoom>
