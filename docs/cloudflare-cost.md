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

Use [BoxscastUsage](../scripts/usage.graphql) with [Cloudflare GraphQL Analytics](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/) and a separate Analytics Read token. Set `account` from the [backend lockfile](../apps/backend/void.lock.json) and `namespace` to the live `boxscast-ext_RoomsIdWs` ID. Use UTC `start` (inclusive) and `end` (exclusive). Keep the token out of GitHub deployments.

For the production comparison, export two complete JSON responses for the same account and namespace. Use the last full 24 hours on V1 and the first uninterrupted 24 hours on Start. Record the exact windows, active Worker versions and routing alongside the exports outside the checkout. Run the [offline comparison](../scripts/ci/usage.ts) from the repository root.

```sh
vpx scripts/ci/usage.ts /private/path/v1.json /private/path/start.json
```

The report shows requests, errors and CPU in microseconds for `boxscast-ext` and `boxscast-web` separately. Change is Start minus V1. An empty series prints `no sample` and has no delta. The web Worker can receive preview probes even while V1 is public. A forwarded request can involve both Workers, so use the backend for public traffic volume and reconcile billing separately. The script rejects [GraphQL errors](https://developers.cloudflare.com/analytics/graphql-api/errors/) even on HTTP 200. Verify the time windows and review the Durable Object sections of both exports manually.

Run [BoxscastRollout](../scripts/rollout.graphql) with the same variables for each window. It groups HTTP responses by script, status code and invocation outcome. Count 4xx and 5xx separately. Leave code 0 out of both groups. The missing-API smoke probe deliberately produces a 404. Compare successful cleanup minutes with the 96 expected quarter-hour slots. A room RPC in a missing slot is supporting evidence only. If any result reaches its row limit, split the window at a minute boundary and rerun both halves.

- Check [Worker metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/) for both scripts as soon as traffic changes. Review HTTP 4xx and 5xx responses, failed asset requests, pairing, editor sessions and WebSocket reconnects separately from invocation errors. Repeat the room checks on any anomaly. Follow the [rollback criteria](deployment.md#rollback-decisions) immediately if continuity breaks.
- Compare CPU and errors per request at similar traffic volumes. If the aggregate cron count is short, check [Cron Events](https://developers.cloudflare.com/workers/configuration/cron-triggers/#view-past-events) or query `workersInvocationsScheduled` for the same Worker and time window. Match successful `*/15 * * * *` invocations by the UTC minute of `scheduledDatetime`. Seconds can vary within a slot. Check for missing or duplicate slots before counting the day as complete.
- Review [Durable Object metrics](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/) by invocation type and status. Investigate CPU, memory and internal failures immediately. Separate client disconnects from exceptions. Track rows read and written, storage, duration and inbound messages. An empty series means no sample was returned.
- Sum requests across statuses for each type. For the forecast, count each HTTP upgrade and RPC once and divide the raw `hibernation` message count by 20. The [20:1 billing ratio](https://developers.cloudflare.com/durable-objects/platform/pricing/#compute-billing) applies only to incoming WebSocket messages. Do not add the periodic message count again.
- Cloudflare reports [WebSocket connection metrics](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/#websocket-metrics) only after the socket closes. The first day's estimate can omit upgrades for OBS sources that stay connected. Reconcile the estimate with Cloudflare's billable usage for the same period, accounting for other projects on the account.
- Compare the first full day with the forecast at the observed streamer count and playback hours. Pause rollout if errors persist or usage exceeds the expected range. This is a manual check with no scheduled CI jobs.

**Pre-V1 baseline** for the 24 hours ending 16 December 2026 at 18:45 UTC. The Worker recorded 109 requests, 214,234 µs CPU and no errors. Durable Objects recorded 539 raw invocations, four client disconnects, one response stream disconnect, 102 rows read and three written. No CPU, memory or fatal internal errors were reported. Stored bytes had no sample.

## M13 production monitoring

The [M13 release](deployment.md#m13-production-release) changed the website first, then the backend. The comparison uses the last full day sampled before the release and the first full day after both Workers activated. Times are UTC and end times are exclusive.

| Window          | Start (UTC)          | End (UTC)            |
| --------------- | -------------------- | -------------------- |
| M12 baseline    | 24 Dec 2026 10:26:00 | 25 Dec 2026 10:26:00 |
| M13 observation | 25 Dec 2026 10:34:19 | 26 Dec 2026 10:34:19 |

**26 December 2026 · Final check.** Both production Workers stayed at 100% on `a39d1b4`. The public and preview checks passed and all 62 asset digests matched. Repeating the queries after the window closed added one backend request and one room disconnect to the M12 baseline. The table uses the refreshed counts. M13 totals were unchanged.

| Metric                                      |                      M12 |                      M13 |
| ------------------------------------------- | -----------------------: | -----------------------: |
| Native Worker requests / errors             |                  528 / 0 |                1,539 / 0 |
| Native Worker CPU / mean per request        |   1,381,503 µs / 2.62 ms |   2,251,090 µs / 1.46 ms |
| Website Worker requests / errors            |                   27 / 0 |                   81 / 0 |
| Website Worker CPU / mean per request       |    521,484 µs / 19.31 ms |  1,481,968 µs / 18.30 ms |
| HTTP 4xx / 5xx across both Workers          |                    2 / 0 |                   11 / 0 |
| Native fetches with status 0                |                       69 |                      222 |
| Successful cleanup slots                    |                  96 / 96 |                  96 / 96 |
| Room HTTP invocations / successful RPCs     |                 69 / 110 |                215 / 293 |
| Incoming hibernation messages               |                    2,181 |                    2,672 |
| Room disconnects (client / response stream) |                   64 / 3 |                   54 / 0 |
| Durable Object CPU / duration               | 2,626,658 µs / 6.57 GB-s | 2,039,092 µs / 6.13 GB-s |
| Rows read / written                         |                803 / 103 |              1,542 / 466 |
| Estimated DO request equivalents            |                   288.05 |                   641.60 |

**Cleanup.** Worker Analytics reported 95 successful runs and no failures. The scheduled invocation history confirmed 96 distinct successful slots, including the first at 10:45 UTC and the missing sample at 21:00:24 UTC on 25 December. The cause of the reporting discrepancy is unknown.

**Traffic.** Both windows include verification traffic. All 4xx responses were 404s. Nine of the 11 M13 responses coincided with streamed POST probes. The other two occurred in the minute when the release checks also requested the missing API path and retired SPA manifest. Aggregate metrics cannot identify the paths. Status 0 includes successful connections and disconnects and is excluded from the HTTP error counts.

**Rooms.** All RPCs succeeded. One room accounted for 162 HTTP invocations and 179 RPCs between 19:19 and 19:26 UTC on 25 December. Peak disconnects per room over five minutes rose from five to eight. The data cannot establish whether clients retried automatically. All Durable Object error records were disconnects, with no CPU limit, memory limit or fatal internal errors. The [editor and OBS checks](compatibility.md#m13-production-continuity) passed across both deployments.

**Cost estimate.** M13 used `215 + 293 + 2,672 / 20 = 641.60` estimated DO request equivalents. Repeating that day for 30 days projects 19,248 requests and 183.79 GB-s, compared with 8,641.5 requests and 196.96 GB-s for M12. Both fit the [Workers Paid model](#v1-baseline) at **$5/month** if the full account allowances are available. Neither window returned a stored-byte sample. Actual charges and per-streamer usage remain unverified.

## M12 production comparison

The [production switch](deployment.md#m12-production-cutover) occurred during the second beginning at 19:27:29 UTC on 23 December 2026. The two 24-hour windows exclude that second. End times are exclusive.

| Window            | Start (UTC)          | End (UTC)            |
| ----------------- | -------------------- | -------------------- |
| V1 baseline       | 22 Dec 2026 19:27:29 | 23 Dec 2026 19:27:29 |
| Start observation | 23 Dec 2026 19:27:30 | 24 Dec 2026 19:27:30 |

**24 December 2026 · Final check.** The [public checks and asset verification](deployment.md#m12-production-cutover) passed. A second query of both windows after 19:40 UTC picked up delayed V1 data. The native Worker count rose from 415 to 419 and room disconnects from 66 to 69. The table uses the refreshed results for the same account and room namespace.

| Metric                                      |                       V1 |                    Start |
| ------------------------------------------- | -----------------------: | -----------------------: |
| Native Worker requests / errors             |                  419 / 0 |                  517 / 0 |
| Native Worker CPU / mean per request        |   1,520,168 µs / 3.63 ms |   1,612,994 µs / 3.12 ms |
| Website Worker requests / errors            |                   18 / 0 |                   27 / 0 |
| Website Worker CPU / mean per request       |    424,024 µs / 23.56 ms |    475,695 µs / 17.62 ms |
| HTTP 4xx / 5xx across both Workers          |                   11 / 0 |                    7 / 0 |
| Native fetches with status 0                |                       84 |                       94 |
| Successful cleanup slots                    |                  95 / 96 |                  96 / 96 |
| Room HTTP invocations / RPCs                |                 75 / 114 |                 94 / 120 |
| Incoming hibernation messages               |                    3,812 |                    3,675 |
| Room disconnects (client / response stream) |                   66 / 3 |                   87 / 3 |
| Durable Object CPU / duration               | 5,073,621 µs / 5.65 GB-s | 3,593,931 µs / 6.69 GB-s |
| Rows read / written                         |                702 / 163 |                586 / 138 |
| Estimated DO request equivalents            |                   379.60 |                   397.75 |

**Traffic and HTTP.** Native requests rose 23.4% and CPU per request fell 14.0%. The windows include verification traffic. The private website handled preview traffic during V1 and forwarded requests during Start, so adding both Workers would double-count some requests. V1 returned ten 404s and one 426. All seven Start 404s coincided by minute and count with the streamed 202 probes. This matches the deliberate missing-API checks, though the aggregates lack request paths. Neither window showed 401, 403 or 429 responses. Status 0 means no HTTP response was recorded.

**Connections.** All Durable Object error records were disconnects. There were no exceptions, CPU or memory limit failures or fatal internal errors. Disconnects occurred in 61 distinct minutes on V1 and 83 on Start. The peak for one room was five in five minutes in both windows. These counts cannot identify individual reconnect attempts. The [production continuity test](compatibility.md#m12-production-continuity) confirmed reconnects, one pairing exchange and reuse of the editor session and OBS source.

**Cleanup.** Neither window recorded a failed run. Only V1 lacked a sample at 16:30 UTC on 23 December. Successful room RPCs covered all 96 slots in both windows, but cannot confirm the missing V1 run.

**Cost estimate.** Using HTTP + RPC + incoming messages / 20, Start used `94 + 120 + 3,675 / 20 = 397.75` request equivalents, up 4.8% from V1. Repeating each day 30 times gives 11,388 requests and 169.41 GB-s for V1 versus 11,932.5 requests and 200.69 GB-s for Start. Both fit the [Workers Paid model](#v1-baseline) at **$5/month** with no projected overage if Boxscast has the full account allowances.

**Data limits.** Open sockets can delay reporting. Neither window returned a stored-byte sample. Streamer hours and account billing data were unavailable, so per-streamer usage and actual charges remain unverified.

## V1 first-day results

The [v1.0.0 release](https://github.com/mrboxs/boxscast-ext/releases/tag/v1.0.0) at `42e0fd5` was monitored from 16 December 2026 at 19:56 UTC inclusive to 17 December at 19:56 UTC exclusive. The window includes subsequent deployments. The latest deployment received 100% of traffic.

| Boxscast metric               |           First 24 hours |
| ----------------------------- | -----------------------: |
| Worker requests / errors      |                  301 / 0 |
| Worker CPU                    |             1,053,098 µs |
| Durable Object invocations    |                    2,396 |
| Durable Object CPU / duration | 2,577,379 µs / 4.88 GB-s |
| Rows read / written           |              1,105 / 240 |

**Forecast comparison.** The 68 HTTP invocations, 141 RPCs and 2,187 inbound hibernation messages give an estimated `68 + 141 + 2,187 / 20 = 318.35` request equivalents. This is 8.9% of the 3,571 first-day requests in the 100-streamer scenario including setup. Actual streamer counts and playback hours were unavailable, so this comparison cannot establish usage per streamer.

**Disconnects.** All 51 Durable Object error records were disconnects (46 client and five response stream). There were no CPU limit, memory limit or fatal internal errors.

**Cleanup.** The 15-minute schedule was active. Worker Analytics recorded 95 successful cron runs and no failed runs. The only missing slot was 17 December at 17:30 UTC. All 96 scheduled minutes had a successful RPC, but the aggregate data cannot confirm that cleanup ran in the missing slot. Check for recurring gaps in the next review.

**Data limits.** Storage returned no sample. The periodic inbound counter reported zero, so the estimate uses the invocation breakdown above. Open sockets can delay reporting. The account recorded 1,267 Worker requests across projects. Billable usage for this window was unavailable.
