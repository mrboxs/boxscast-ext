# Cloudflare capacity and cost

Run `vpx scripts/cost.ts` offline. Pass playback hours per day, estimated active milliseconds per event and successful dashboard saves per day, for example `vpx scripts/cost.ts 4 25 6`. These are forecasts. No account billing data or production load test is used.

## V1 baseline

Each streamer runs one publisher and one OBS source for four hours every day for 30 days. One paired editor opens a bookmark daily and saves six changes. Every room is created on day one. The simulator samples a 200-second song every second through the extension's `shouldPublish` function. Each song changes ID. A four-hour stream generates 504 playback messages, including initial snapshots and corrections.

| Daily streamers | DO requests/day after setup | DO requests/month | DO GB-s/month | Workers Paid estimate/month |
| --------------: | --------------------------: | ----------------: | ------------: | --------------------------: |
|             100 |                       3,061 |            92,340 |         2,103 |                       $5.00 |
|           1,000 |                      29,746 |           897,480 |        21,007 |                       $5.00 |
|          10,000 |                     296,596 |         8,948,880 |       210,046 |                       $6.20 |

- Each room uses three socket upgrades, one ticket RPC and 513 incoming messages per day (504 playback, three authentications and six saves). Setup adds two incoming messages for migration and pairing, plus five RPCs for room creation, retention registration, pairing exchange, editor expiry registration and copying the OBS URL. The scheduled job adds 96 index queries per day across the deployment. [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) counts incoming messages at 20 per compute request. Outbound messages are free. Analytics show raw messages.
- Duration assumes 0.125 GB per active room, 5 ms of active wall time per message, open, close and RPC, plus one second per socket waiting for authentication. Idle time assumes [hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/). At 25 ms per event, 10,000 rooms reach 600,228 GB-s and $18.70. With 24 hours of playback at 5 ms, they reach $24.40.
- [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) includes a $5 account minimum. The model adds $0.15 per started million DO requests over 1 million and $12.50 per started million GB-s above 400,000. It assumes no other usage consumes the allowances. It excludes taxes, storage, logs, Worker request and CPU overages. Check Worker invocations, asset routing and cache hits separately.
- Free has separate daily allowances of 100,000 Worker requests, 100,000 DO requests and 13,000 DO GB-s. At 1,000 rooms the baseline fits these budgets if other traffic is low. At 10,000 the DO request budget alone is exceeded. At 24 hours even 1,000 rooms exceed it. Reconnects, seeking, extra OBS sources, forced updates and other projects can materially change usage. Only playing tracks resync. Pausing sends the change once. The viewer handles the hide delay locally. Reconnects and manual edits can still trigger snapshots.

## Controls and verification

Session creation allows 10 attempts per minute per IP and WebSocket upgrades allow 60. Cloudflare [rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) are approximate per location. The upgrade check runs inside the Durable Object, so refused upgrades still incur work. Origin checks complement token authentication. Clients without an Origin header are supported.

Each room accepts one publisher, eight viewers, eight separate editor connections and four connections awaiting authentication. Each editor can attempt ten configuration updates per second. Opening a viewer reads the room configuration. Saves check the session and revision in a transaction, and the room checks editor sessions before delivery. The model counts editor traffic once per daily visit. Extra tabs and reconnects each need another ticket and socket. Each accepted save persists one document. Playback is held in socket state. The 8-second deadline is cleared on authentication or close. A publisher can send 20 messages per one-second window. URL resets are limited to one every five seconds across reconnects. Exceeding room limits closes the offending socket with 4429. Clients retry with backoff. A rejected second reset leaves the first URL valid.

Run `vpx tests/rooms.ts` on the local development server. Limits and idle timeouts are tested only on loopback. The production smoke test uses two synthetic rooms and checks isolation, pairing, offline editing, saved configuration, URL recovery, revocation and playback. Before widening the rollout, compare a full day of Worker requests and CPU time, DO duration, incoming messages, storage writes and errors with the estimates in the Cloudflare dashboard. Watch for reconnect spikes and growth in unused rooms. Every 15 minutes cleanup processes up to 40 due entries shared by room retention and editor expiry. Budget one extra RPC per due entry and one per batch with completed checks. The first-month estimate excludes these later checks, retries and URL resets. The last authenticated disconnect extends retention by 90 days. Legacy rooms that never reconnect cannot be discovered by the index. These controls do not impose an account-wide spending cap.

## Rollout monitoring

Run [BoxscastUsage](../scripts/usage.graphql) in the [Cloudflare GraphQL Analytics API](https://developers.cloudflare.com/analytics/graphql-api/) with Analytics Read access. Use the account from `void.lock.json`, the live `boxscast-ext_RoomsIdWs` namespace ID and UTC timestamps `start` (inclusive) and `end` (exclusive) covering 24 hours. Keep analytics access separate from the GitHub deploy token.

- Check [Worker metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/) after deployment. Investigate errors and unexpected increases in requests or CPU time. Confirm scheduled invocations continue every 15 minutes.
- Review [Durable Object metrics](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/) by status. Investigate CPU, memory and internal failures immediately. Separate client disconnects from exceptions. Track rows read and written, storage, duration and inbound messages. An empty series means no sample was returned.
- Compare the first full day with the forecast at the observed streamer count and playback hours. Check account usage and billing for actual cost. Pause rollout if errors persist or usage exceeds the expected range. This is a manual check with no scheduled CI jobs.

**Pre-V1 baseline** for the 24 hours ending 16 December 2026 at 18:45 UTC. The Worker recorded 109 requests, 214,234 µs CPU and no errors. Durable Objects recorded 539 requests, four client disconnects, one response stream disconnect, 102 rows read and three written. No CPU, memory or fatal internal errors were reported. Stored bytes had no sample.
