# Cloudflare capacity and cost

Run `vpx scripts/cost.ts` offline. Pass playback hours per day and estimated active milliseconds per event to explore other workloads, for example `vpx scripts/cost.ts 4 25`. These are forecasts. No account billing data or production load test is used.

## Baseline

Each streamer runs one publisher and one OBS source for four hours every day for 30 days. Every room is created once on day one. The simulator samples a 200-second song every second through the extension's `shouldPublish` function. Each song changes ID. There are 504 playback messages per day, including initial snapshots and resyncs, plus two authentication messages.

| Daily streamers | DO requests/day after setup | DO requests/month | DO GB-s/month | Workers Paid estimate/month |
| --------------: | --------------------------: | ----------------: | ------------: | --------------------------: |
|             100 |                       2,730 |            82,000 |         1,707 |                       $5.00 |
|           1,000 |                      27,300 |           820,000 |        17,064 |                       $5.00 |
|          10,000 |                     273,000 |         8,200,000 |       170,632 |                       $6.20 |

- Each room adds two WebSocket upgrades per day, 506 incoming messages divided by 20 for billing, and one initialization RPC in the first month. Outbound messages are free. Analytics show raw messages. See [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).
- Duration assumes 0.125 GB per active room, 5 ms of active wall time per message, open, close and initialization, plus two seconds per day waiting for authentication. Idle time assumes [hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/). At 25 ms per event, 10,000 rooms reach 553,157 GB-s and $18.70. With 24 hours of playback at 5 ms, they reach $24.25.
- [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) includes a $5 account minimum. The model adds $0.15 per started million DO requests over 1 million and $12.50 per started million GB-s above 400,000. It assumes no other usage consumes the allowances. It excludes taxes, storage, logs, Worker request and CPU overages. At 10,000 rooms, even eight Worker invocations per daily session plus initial creation would use 2.41 million requests in 30 days. Check asset routing and cache hits separately.
- Free has separate daily allowances of 100,000 Worker requests, 100,000 DO requests and 13,000 DO GB-s. At 1,000 rooms the baseline fits these budgets if other traffic is low. At 10,000 the DO request budget alone is exceeded. At 24 hours even 1,000 rooms exceed it. Reconnects, seeking, extra OBS sources, forced updates and other projects can materially change usage. A paused track also resyncs while broadcasting.

## Controls and verification

Session creation allows 10 attempts per minute per IP and WebSocket upgrades allow 60. Cloudflare [rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) are approximate per location. The upgrade check runs inside the Durable Object, so refused upgrades still incur work. Origin checks complement token authentication. Clients without an Origin header are supported.

Each room accepts one publisher, eight viewers and four connections awaiting authentication. The 8-second deadline is cleared on authentication or close. A publisher can send 20 messages per one-second window. URL resets are limited to one every five seconds across reconnects. Exceeding room limits closes the offending socket with 4429. Clients retry with backoff. A rejected second reset leaves the first URL valid.

Run `vpx tests/rooms.ts` on the local development server. Limits and idle timeouts are tested only on loopback. The production smoke test uses two synthetic rooms and checks isolation, revocation and playback. Before widening the rollout, compare a full day of Worker requests and CPU time, DO duration, incoming messages, storage writes and errors with the estimates in the Cloudflare dashboard. Watch for reconnect spikes and growth in unused rooms. Credentials persist until replaced and there is no automatic deletion of abandoned rooms. These controls do not impose an account-wide spending cap.
