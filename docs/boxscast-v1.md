# Boxscast V1 architecture

One room connects Spotify, the browser dashboard and OBS. The dashboard saves appearance changes directly to the room. Spotify can keep sharing playback after the dashboard closes.

[Setup](../README.md#connect-obs) · [Testing](compatibility.md) · [Release plan](boxscast-release.md) · [Studio proposal](boxscast-studio.md)

## Who does what

| Component                                                          | Responsibility                                                                    |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| [Spicetify publisher](../apps/extension/src/index.ts)              | Remembers opt-in per server, shares eligible music tracks and starts pairing.     |
| [Dashboard](../apps/web/src/features/dashboard/dashboard-page.tsx) | Edits appearance, previews playback and manages viewer URLs and browser sessions. |
| [Room](../apps/backend/routes/rooms/%5Bid%5D.ws.ts)                | Authenticates peers, stores configuration and broadcasts playback and appearance. |
| [OBS viewer](../apps/web/src/features/overlay/overlay-page.tsx)    | Renders the overlay and advances progress locally. Viewer access is read-only.    |

## One origin and two Workers

Spotify, the dashboard and OBS use the same public origin. The [native Worker](../apps/backend/void.config.ts) owns the room namespace, publisher and editor APIs, WebSocket upgrades, rate limits, recovery key and scheduled cleanup. It is the only public entry point.

The [website middleware](../apps/backend/middleware/website.ts) keeps `/api` and `/rooms` on that Worker. Through the required `WEBSITE` service binding, it forwards the original request to the private [Start Worker](../apps/web/void.config.ts). Start serves fingerprinted assets under `/start/assets/`. The native Worker still answers `/assets/` requests from open V1 tabs.

The [Start routes](../apps/web/src/routes/) render the landing page and privacy policy on the server. The license route returns plain text. The dashboard and overlay run in the browser, where pairing grants and viewer tokens arrive in URL fragments. The sample dashboard opens without a room. Both the editor preview and the OBS page use the [same renderer](../apps/web/src/features/overlay/).

Start owns all document routes, brand components, global CSS and third-party notices. Missing website service responses fail with 503. Overlay errors stay transparent. The native Worker ships no HTML entry. [Archived recovery](deployment.md#archived-v1-recovery) restores the previous Worker and matching assets together.

## Playback

The [wire protocol](../packages/shared/src/protocol.ts) separates playback from configuration in protocol 2. Each room has one active publisher. A replacement starts a new sequence. A null track can mean unsupported content, so editors receive publisher presence separately.

The [playback rules](../packages/shared/src/playback.ts) send track and state changes, seeks with at least 1.5 seconds of drift, and corrections every 30 seconds while playing. The room timestamps playback. A playing snapshot expires after 65 seconds or 1.5 seconds past the projected end, whichever comes first.

Pause age survives same-track seeks, theme changes and viewer refreshes. Viewers apply the configured hide delay. Disconnect clears playback. The room keeps no listening history.

## Appearance and autosave

The [configuration schema](../packages/shared/src/config.ts) wraps [appearance settings](../packages/shared/src/appearance.ts) in schema version 1. Revision 0 means no saved document. Explicitly saving the defaults creates a revision.

The [dashboard sync logic](../apps/web/src/features/dashboard/dashboard-sync.ts) groups edits over 150 ms and allows one pending save. A write includes the base revision and request ID. Only the matching acknowledgement completes it. A stale revision prompts the user to keep or discard local changes. After an interruption the editor reads a fresh snapshot before retrying.

## Pairing and URL recovery

1. The publisher requests a [single-use grant](../apps/backend/server/pairing.ts) valid for 60 seconds. The dashboard removes it from browser history and exchanges it through the [editor API](../apps/backend/routes/api/editor/%5Bid%5D.ts). The publisher credential stays in Spotify.
2. A room-scoped HttpOnly cookie lasts 30 days. Pairing a fifth browser revokes the oldest session. Each editor socket uses a single-use 30-second ticket. Signing out revokes access.
3. A paired editor can copy or reset the OBS URL while Spotify is offline. The room uses a digest for viewer authentication and an [encrypted copy](../apps/backend/server/viewer.ts) for recovery. A confirmed reset revokes the previous URL.

See [production readiness](boxscast-release.md#release-2--production-readiness) for key management and [privacy](../PRIVACY.md) for storage and retention.

## Upgrades

The first upgraded publisher can import verified viewer credentials and initialize a missing configuration once. Saved dashboard settings always win. Legacy viewers receive appearance with playback. Keep the legacy adapter through V1 and at least one subsequent compatible release.

## Implementation history

The V1 transition is complete. The original [transition roadmap](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/boxscast-v1.md), [TRANS-0 contracts](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/trans-0.md) and [TRANS-6 test report](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/trans-6.md) are preserved at commit `487c7f7`.
