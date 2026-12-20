import 'void/routes'
import type { ClientRoom } from './room-types'

declare module 'void/routes' {
	interface WebSocketRouteMap {
		'/rooms/[id]': ClientRoom
	}
}
