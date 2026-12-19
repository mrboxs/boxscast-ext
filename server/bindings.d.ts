import type { RoomsIdWs } from './room-object'

declare global {
	namespace Cloudflare {
		interface Env extends VoidGeneratedEnvBindings {
			RoomsIdWs: DurableObjectNamespace<RoomsIdWs>
		}
	}
}
