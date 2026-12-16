# TRANS-6 — V1 release candidate

The [V1 acceptance scenarios](boxscast-v1.md#v1-acceptance-scenarios) passed locally on 16 December 2026. This candidate covers the Spotify extension, paired dashboard, room service and OBS Browser Source page. Production deployment and public release are separate decisions.

## What was exercised

The browser run loaded the built loopback extension in Chromium with a simulated Spicetify player, an isolated browser profile, a real local Void Worker and a separate overlay page. Unit tests exercised time-dependent behavior and injected failures. No production credentials, live Cloudflare traffic or native OBS installation were required. The GitHub Actions compatibility matrix was skipped. Native desktop and cross-platform coverage is outside this run.

| Scenario                             | Result and evidence                                                                                                                                                                                                                       |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh install and sample             | The [bundle test](../tests/bundle.ts) opened the dashboard before Connect without creating a socket. Chromium showed a sample and left sharing off.                                                                                       |
| Connect and pair                     | The popup opened the paired dashboard and the synthetic track appeared in the preview and the OBS page. The [session tests](../tests/dashboard-session.test.ts) check removal of the grant from history.                                  |
| Change appearance                    | The browser run exercised all five themes, Auto, all five swatches, the color picker, hex input, artwork, progress, all delay choices and Restore defaults. The OBS page updated on the same track.                                       |
| Close dashboard and reconnect        | After editing offline and closing the dashboard, the same OBS URL showed the new theme on reconnect. The bundle test also restores the saved sharing preference after restart.                                                            |
| Switch, seek, pause and resume       | Chromium showed the next title with an active marquee, updated the paused position, hid the overlay and restored it on resume. [Playback tests](../tests/playback.test.ts) cover clock projection and drift.                              |
| Refresh or change theme during pause | Chromium exercised reload and a theme change during a five-second pause. [Overlay tests](../tests/overlay-state.test.ts) check the original deadline at 5, 10 and 30 seconds and visibility after 90 seconds for Never.                   |
| Edit while disconnected              | Disconnect cleared OBS. Sample data stayed in the preview. The paired browser could save changes and manage the URL offline.                                                                                                              |
| Rotate viewer access                 | The [loopback room test](../tests/rooms.ts) rejected an unconfirmed reset, disconnected the old viewer, rejected its URL, then verified playback and saved appearance on the replacement URL after publisher reconnect.                   |
| Enforce permissions                  | The room test rejected a reused grant, a replayed ticket, a wrong room, a disallowed editor origin and viewer writes. An exhausted ticket window returns a temporary error without expiring the session.                                  |
| Renew access                         | [Room tests](../tests/config-room.test.ts) advanced the clock by 30 days, denied access to the old session and paired a new browser to the original URL.                                                                                  |
| Concurrent edits and failures        | [Dashboard tests](../tests/dashboard-sync.test.ts) and room tests cover stale revisions, interrupted writes and retries. A failed save cannot advance the revision. A closing viewer cannot prevent other clients from receiving updates. |
| Upgrade                              | The old local appearance migrated once. An editor save racing the import retained explicit defaults. A retry preserved the committed revision and the verified viewer URL.                                                                |

## Access and storage review

- The publisher keeps its credential in Spotify. A paired browser uses a room-scoped HttpOnly cookie and a single-use ticket. Viewers only read playback and configuration. The [editor endpoint](../routes/api/editor/%5Bid%5D.ts) requires the same origin and sends no-store responses.
- [Recovery](../server/viewer.ts) checks the editor session and current viewer digest before returning a link. Missing recovery material leaves a working link valid. Follow the [recovery and upgrade instructions](self-hosting.md#viewer-recovery-key) before changing the Worker key.
- The [room fixture](../tests/config-room.test.ts) counted one session read and no persistent writes for a playback update with an editor and viewer connected. One accepted edit wrote one configuration document. These counts describe storage calls in the fixture, not billed rows.
- [Retention tests](../tests/retention.test.ts) verify the 90-day inactivity deadline and partial cleanup failures. Completed entries leave the due batch or receive a new deadline. Failed entries stay queued. An unused cookie does not extend retention.
- The [Cloudflare model](cloudflare-cost.md) includes migration, first pairing, daily editor tickets and saves. Compare the forecast against actual requests, storage, CPU and hibernation after deployment. No production usage was measured.

## Repeat the local checks

Follow [loopback setup](self-hosting.md#test-on-loopback) and keep the local server running. In a second terminal run the commands below. The browser scenarios above used a temporary Chromium harness. The commands cover automated assertions and the static theme baseline.

```sh
vp check
vp test
vp run build
vpx tests/bundle.ts
vp run test:local
vpx tests/visual.tsx
vpx scripts/cost.ts 4 5 6
```

For a hands-on repeat, use a separate test room and the [OBS setup](../README.md#connect-obs). Keep the original viewer URL private. Test a reset only in that room because it immediately revokes every source using its previous URL.
