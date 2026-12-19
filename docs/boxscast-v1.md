# Boxscast V1 architecture

One room connects Spotify, the browser dashboard and OBS. The dashboard saves appearance changes directly to the room. Spotify can keep sharing playback after the dashboard closes.

[Setup](../README.md#connect-obs) · [Testing](compatibility.md) · [Release plan](boxscast-release.md) · [Studio proposal](boxscast-studio.md)

## Who does what

| Component                                    | Responsibility                                                                    |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| [Spicetify publisher](../extension/index.ts) | Remembers opt-in per server, shares eligible music tracks and starts pairing.     |
| [Dashboard](../src/Dashboard.tsx)            | Edits appearance, previews playback and manages viewer URLs and browser sessions. |
| [Room](../server/room.ts)                    | Authenticates peers, stores configuration and broadcasts playback and appearance. |
| [OBS viewer](../src/routes/overlay.$id.tsx)  | Renders the overlay and advances progress locally. Viewer access is read-only.    |

## Web routes and Worker

[TanStack Start](https://void.cloud/integrations/frameworks/tanstack-start) serves pages and HTTP endpoints from [src/routes](../src/routes). The home page and transparent overlay shell render on the server. The dashboard starts pairing in the browser before rendering, and the overlay reads the viewer token in the browser. Both credentials arrive in URL fragments. Run `vp run dev` after adding or renaming routes and commit the generated `src/routeTree.gen.ts` with the changes.

The [Worker](../server/worker.ts) checks the origin, room ID and rate limit before forwarding a WebSocket upgrade to the [Cloudflare Durable Object](../server/room-object.ts). The [extension, dashboard and overlay](../shared/connection.ts) use the browser WebSocket API. The object validates messages against the [shared schemas](../shared/protocol.ts) and uses the [Hibernation API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) to keep connection state across idle periods.

HTTP handlers and the [Void cleanup cron](../crons/rooms.ts) use [typed RPC](../server/room-stub.ts) to reach the same objects. Keep the `RoomsIdWs` binding, `void-ws-v1` SQLite migration and `id=<uuid>` instance names stable. The expiry index uses `id=room-expiry` and is only accessible over RPC.

## Playback

The [wire protocol](../shared/protocol.ts) separates playback from configuration in protocol 2. Each room has one active publisher. A replacement starts a new sequence. A null track can mean unsupported content, so editors receive publisher presence separately.

The [playback rules](../shared/playback.ts) send track and state changes, seeks with at least 1.5 seconds of drift, and corrections every 30 seconds while playing. The room timestamps playback. A playing snapshot expires after 65 seconds or 1.5 seconds past the projected end, whichever comes first.

Pause age survives same-track seeks, theme changes and viewer refreshes. Viewers apply the configured hide delay. Disconnect clears playback. The room keeps no listening history.

## Appearance and autosave

The [configuration schema](../shared/config.ts) wraps [appearance settings](../shared/appearance.ts) in schema version 1. Revision 0 means no saved document. Explicitly saving the defaults creates a revision.

The [dashboard sync logic](../src/dashboard-sync.ts) groups edits over 150 ms and allows one pending save. A write includes the base revision and request ID. Only the matching acknowledgement completes it. A stale revision prompts the user to keep or discard local changes. After an interruption the editor reads a fresh snapshot before retrying.

## Pairing and URL recovery

1. The publisher requests a [single-use grant](../server/pairing.ts) valid for 60 seconds. The dashboard removes it from browser history and exchanges it through the [editor API](../src/routes/api.editor.$id.ts). The publisher credential stays in Spotify.
2. A room-scoped HttpOnly cookie lasts 30 days. Pairing a fifth browser revokes the oldest session. Each editor socket uses a single-use 30-second ticket. Signing out revokes access.
3. A paired editor can copy or reset the OBS URL while Spotify is offline. The room uses a digest for viewer authentication and an [encrypted copy](../server/viewer.ts) for recovery. A confirmed reset revokes the previous URL.

See [production readiness](boxscast-release.md#release-2--production-readiness) for key management and [privacy](../PRIVACY.md) for storage and retention.

## Upgrades

The first upgraded publisher can import verified viewer credentials and initialize a missing configuration once. Saved dashboard settings always win. Legacy viewers receive appearance with playback. Keep the legacy adapter through V1 and at least one subsequent compatible release.

## Implementation history

The V1 transition is complete. The original [transition roadmap](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/boxscast-v1.md), [TRANS-0 contracts](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/trans-0.md) and [TRANS-6 test report](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/trans-6.md) are preserved at commit `487c7f7`.
