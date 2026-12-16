# Boxscast V1 — Web configuration transition

**Release target** — Web configuration is the planned first public release of Boxscast. This document records the agreed scope and proposed implementation. Work starts from Phase 5C (`b077f41`). TRANS-6 produces a release candidate for review. Branding, release preparation and production deployment remain separate steps.

**Product goal** — Give users the same overlay and appearance controls they have today, with settings in the browser and a small Spicetify popup. Keep one room, one overlay and one active configuration. Users can get started without registering an account.

**Roadmap boundary** — Complete this transition before EXP-0. The [Boxscast Studio experiment](boxscast-studio.md) remains a separate future plan. Its local prototype is independent of the V1 release.

## User experience

### Spotify extension

Open **Profile → Boxscast** to see connection status, **Connect** or **Disconnect**, and **Open Dashboard**. Broadcasting starts off for new users. Connecting opts into playback sharing. Remember that choice across restarts and reconnect automatically after temporary failures.

The extension reads supported Spotify metadata, publishes playback, manages the publisher session and initiates browser pairing. Move preview, appearance controls and OBS URL management to the website. Opening the website must never start broadcasting on its own.

### Web configuration

Use a single responsive page with connection status, preview, appearance controls and OBS Browser Source actions. Keep all five themes and the existing defaults.

| Control          | Options                                        | Default   |
| ---------------- | ---------------------------------------------- | --------- |
| Theme            | Album, Midnight, Paper, Clear, Liquid Glass    | Album     |
| Accent           | Auto, five existing swatches, custom hex color | Auto      |
| Album cover      | On or off                                      | On        |
| Progress bar     | On or off                                      | On        |
| Hide when paused | Never, 5, 10 or 30 seconds                     | 5 seconds |

Include **Restore defaults**, **Copy OBS URL** and **Reset URL** with confirmation. Reuse the current renderer for both live and sample previews. Label the preview mode and show the 480 × 120 px source dimensions.

Apply each edit to the preview immediately. Autosave valid changes and synchronize them to OBS without a manual Save or Publish action. Show Saving, Saved and Sync failed states. Only show Saved after server acknowledgement. Keep failed edits visible and offer a retry.

### User journeys

1. **First connection** — Install the extension, connect, open the dashboard, pair automatically, customize the overlay and copy the URL into an OBS Browser Source.
2. **Returning user** — Restore a valid dashboard session, load the saved configuration and apply edits to the same OBS URL.
3. **Before connecting** — Show onboarding and a sample preview. Explain how to connect through Spotify. No room access or live playback is required for the sample.
4. **Spotify disconnected** — A paired browser with a valid session can still edit, save and manage the OBS URL. Show sample data in the dashboard only. Resume with the latest saved settings when Spotify reconnects.
5. **Dashboard closed** — Spotify and OBS keep working independently. OBS remains transparent outside the overlay and clears when sharing stops.

The Phase 5C extension could preview a real track locally while broadcasting is off. A separate website cannot read that local state directly. V1 uses sample data in this case to preserve opt-in sharing.

## Architecture

Separate playback from configuration so a song change cannot overwrite a theme and a theme change needs no new Spotify event.

| Component           | Responsibility                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| Spicetify publisher | Track changes, seeking, play/pause, periodic corrections, unsupported-content filtering, pairing and reconnect |
| Web dashboard       | Live or sample preview, appearance editing, autosave, sync feedback and viewer URL management                  |
| Void room           | Authenticate clients, isolate roles, retain configuration, track playback timing and synchronize subscribers   |
| Shared renderer     | Render the existing themes, accent, artwork, progress, animations and pause visibility                         |
| OBS viewer          | Load initial state, apply updates and reconnect using the existing viewer URL                                  |

### Data contracts

At the baseline, `track.appearance` travels with playback and the publisher uses `hideAfter` to clear paused tracks. Move appearance into its own versioned document. Reuse the existing [Appearance type, validator and defaults](../shared/appearance.ts). The proposed contracts are illustrative.

```ts
type PlaybackTrack = {
	id: string
	title: string
	artist: string
	artworkId?: string
	durationMs: number
	positionMs: number
	playing: boolean
	updatedAt: number
}

type OverlayConfig = {
	schemaVersion: 1
	appearance: Appearance
}

type SavedConfig = {
	revision: number
	updatedAt: number
	config: OverlayConfig
}
```

Use a nullable track to signal cleared playback. Keep server revision numbers separate from the document schema version. Pass track and appearance independently to the existing NowPlaying component. A later Studio schema can migrate V1 themes into templates.

### Storage and lifetime

Start with existing room storage. Evaluate the cost before adding any new service.

| State                      | Proposed storage and lifetime                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| Playback and pause timing  | Active publisher state only. Clear on disconnect or unsupported content. Keep no listening history. |
| Configuration and revision | Persistent room storage until room cleanup. Survive browser, Spotify and OBS restarts.              |
| Publisher credential       | Spotify local storage. Keep the corresponding hash on the server.                                   |
| Editor access              | Expiring browser session with server-side revocation.                                               |
| Pairing credential         | Short-lived, single-use room state.                                                                 |
| Viewer access              | Persistent OBS URL until reset or room expiry.                                                      |

Integrate configuration and editor sessions into existing room cleanup. Count connected, unexpired editors toward the existing 90-day inactivity policy. Measure storage operations, connection limits and hibernation behavior against the [Cloudflare cost model](cloudflare-cost.md).

### Pairing and permissions

A connected publisher requests a short-lived pairing credential when the user opens the dashboard. The browser exchanges it once for an editor session scoped to that room. Keep the publisher token in Spotify. Allow fresh pairing from the extension when a browser changes or its session expires.

| Role      | Allowed operations                                                                |
| --------- | --------------------------------------------------------------------------------- |
| Publisher | Send playback and initiate dashboard pairing                                      |
| Editor    | Read playback and configuration, update configuration, copy and reset the OBS URL |
| Viewer    | Read playback and configuration for rendering                                     |

**URL recovery** — [TRANS-0](trans-0.md#copying-the-same-obs-url-with-spotify-offline) specifies a verified one-time import and encrypted recovery copy. Existing URLs remain valid during migration. TRANS-3 imports the verified credential when the publisher requests pairing.

### Synchronization

V1 messages extend the [existing protocol](../shared/protocol.ts). See the [TRANS-0 contracts](trans-0.md#trans-1-and-trans-2-contracts) for version negotiation and conflicts.

| Message                           | Direction                            | Purpose                                                       |
| --------------------------------- | ------------------------------------ | ------------------------------------------------------------- |
| `auth`, `ready`                   | Client ↔ room                        | Authenticate and establish role                               |
| `migrate`, `migrated`             | Publisher ↔ room                     | Import valid local settings once and acknowledge completion   |
| `publisher.status`                | Room → editor                        | Report publisher presence independently of track availability |
| `playback`                        | Publisher → room → editor and viewer | Deliver current track or clear state                          |
| `config.snapshot`                 | Room → editor and viewer             | Load configuration and revision on connection or reconnect    |
| `config.update`                   | Editor → room                        | Submit a validated change against a known revision            |
| `config.updated`                  | Room → editor and viewer             | Distribute the persisted revision                             |
| `config.saved`, `config.conflict` | Room → writing editor                | Acknowledge or reject a specific save by request ID           |
| `pair`, `pair.granted`            | Publisher ↔ room                     | Request a single-use browser grant                            |
| `viewer.changed`                  | Room → editors                       | Invalidate prior links after a confirmed dashboard reset      |

- Send playback and configuration snapshots independently, including configuration when no track is active.
- Debounce rapid color changes, validate writes server-side and enforce rate limits. Persist before acknowledging or broadcasting the new revision.
- Detect stale revisions from other tabs and reconcile with server state before retrying. Avoid silently overwriting newer edits.
- Preserve local progress interpolation and existing playback correction intervals. Theme edits must not restart playback or trigger an extra publisher update.
- Preserve the original pause time across configuration changes and viewer refreshes. Recalculate visibility against elapsed pause time. Switching to Never can reveal a still-paused track immediately.
- Continue clearing ads, local files and podcast episodes. Never send sample tracks to OBS.

### Frontend boundaries

Keep dashboard UI and session logic separate from the OBS entry point. Share NowPlaying, Marquee, palette and overlay styles across dashboard and viewer. Keep editor dependencies out of OBS and remove renderer dependencies from the extension. Reorganize files incrementally as those boundaries become necessary.

## Migration

Preserve the room ID, publisher credential, broadcast preference and existing OBS URL wherever possible. Import valid local appearance once through a narrowly scoped migration path. Normal publisher updates carry metadata only.

Distinguish an uninitialized room from one whose owner explicitly chose defaults. Import only if no configuration has been saved. Make initialization atomic and retries idempotent so a stale extension cannot overwrite a dashboard edit. Keep the local copy through the rollback window.

Support legacy publishers and viewers through V1 and at least one subsequent compatible release. Test mixed versions, rollback and old-client pause behavior before changing production traffic.

## Delivery roadmap

### T1 — Foundation

#### TRANS-0 — Decisions and baseline

See the [audit, implementation contracts and local regression run](trans-0.md).

- [x] Audit playback, appearance, authentication, room cleanup and URL rotation.
- [x] Capture existing visuals and behavior in regression tests. Prepare isolated local development.
- [x] Specify contracts, role permissions, pairing, URL recovery, session expiry and migration order.
- [x] Decide how to support legacy clients and roll back safely.

#### TRANS-1 — Separate playback and configuration

- [x] Introduce schema V1 and independent renderer inputs, with a temporary compatibility adapter where needed.
- [x] Move pause visibility out of publishing while preserving timing, automatic accent and animations.
- [x] Test validation, pause deadlines, progress and all existing themes.

The renderer now receives track metadata and appearance separately. The [V1 schema](../shared/config.ts) validates configuration documents. The Phase 5C extension saves appearance locally and the [wire adapter](../shared/protocol.ts) carries it in legacy snapshots. The room preserves pause age across edits and seeks. Hiding a paused track only affects display.

All five static themes match the TRANS-0 visual baseline. Live desktop checks remain part of TRANS-6.

### T2 — Persistence and access

#### TRANS-2 — Room configuration

- [x] Implement initialization, validation, persistence, revisions and authorized configuration operations.
- [x] Add snapshots, change notifications, reconnect handling, rate limits and cleanup.
- [x] Test concurrent edits, storage failures, inactive rooms and restarts.

[Room storage](../server/room-config.ts) holds one validated V1 document. Revision 0 is virtual. Until the first save, a legacy publisher's appearance can temporarily supply the preview and overlay settings. Saving defaults creates a real revision. After that, legacy playback cannot overwrite saved preferences.

Protocol 2 viewers receive a configuration snapshot before playback on every connection. Editors submit a request ID and base revision. A transaction checks the active session and revision before saving. The writer receives a matching acknowledgement, conflict or storage error. Other subscribers receive committed updates. Existing OBS URLs continue to work.

Only server-side code can issue a 30-second, single-use ticket for a stored editor session. TRANS-5 moves the remaining local preferences into the room.

#### TRANS-3 — Dashboard pairing

- [x] Implement one-time pairing, editor authorization, session restoration, expiry and revocation.
- [x] Support new browsers and authorized OBS URL copying and rotation.
- [x] Test replay, expired credentials, cross-room access and viewer isolation.

**Open Dashboard** requests a one-time 60-second grant from the connected publisher. The dashboard strips the fragment and exchanges it for a 30-day room cookie. Each browser connection requests a fresh ticket. Pairing a fifth browser revokes the oldest. Session checks block access at expiry, and the scheduled sweep closes idle expired sockets.

The [editor endpoint](../routes/api/editor/%5Bid%5D.ts) handles pairing, tickets, copying, confirmed reset and sign-out by same-origin POST. After pairing, only editors can reset the link. Unpaired legacy installations retain publisher rotation. Provision the [recovery key](self-hosting.md#viewer-recovery-key) before rollout.

The initial [dashboard](../src/Dashboard.tsx) supports a theme change, URL management and sign-out with Spotify offline. A saved revision takes precedence over local appearance.

### T3 — User experience

**Done.** All overlay settings and OBS URL actions are available in the dashboard. After the one-time migration, the extension handles connection, pairing and playback.

#### TRANS-4 — Web configuration

- [x] Build the responsive page, status indicator, live and sample previews, and all existing controls.
- [x] Add restore defaults, copy URL, reset confirmation, autosave and sync feedback.
- [x] Handle loading, disconnected, unpaired, expired and failed states.

The [dashboard](../src/Dashboard.tsx) uses shadcn components and the same NowPlaying renderer as OBS. Open `/dashboard` for an unpaired sample. A paired room shows live Spotify playback when available and a sample when idle. The preview stays visible while paused and indicates when OBS hides the track.

[Autosave](../src/dashboard-sync.ts) previews edits immediately, waits 150 ms after changes and allows one request in flight. A matching acknowledgement releases the next queued edit. Failed edits stay in the current tab. On conflict choose **Use my changes** to replace the latest configuration or **Use saved version** to discard the draft. Reloading discards unsaved edits.

#### TRANS-5 — Minimal extension

- [x] Wire the profile popup to Connect, Disconnect, Open Dashboard and connection status.
- [x] Migrate local appearance once. Preserve opt-in, reconnect and metadata filtering.
- [x] Remove embedded settings, preview, renderer dependencies and URL controls after dashboard parity is verified.
- [x] Check extension bundle size and confirm that routine playback carries no appearance data.

The [profile popup](../extension/modal.ts) opens the sample dashboard when sharing is off. Connect to pair a browser. The extension sends protocol 2 playback with metadata only. The production bundle measured 22,845 bytes after removing Preact and the embedded renderer, down from 67,859 bytes in TRANS-4.

On first connection the room requests a separate `migrate` message. The [publisher import](../server/pairing.ts) verifies the viewer credential and saves valid local settings only if no web revision exists. A room flag records completion even without a valid preference. Retries receive `migrated` without another write. The extension retains the local copy for rollback and waits for acknowledgement before publishing. Older servers prompt for an upgrade.

### T4 — Release candidate

**Done.** Boxscast V1 passed all twelve local acceptance scenarios and release candidate review.

#### TRANS-6 — Integration and stabilization

- [x] Run the twelve V1 acceptance scenarios locally.
- [x] Verify legacy migration, reconnects, room cleanup and the Cloudflare usage model.
- [x] Review permissions, credential handling, privacy, retention and recovery.
- [x] Update installation, OBS, self-hosting and privacy documentation before public release.

See [TRANS-6 results](trans-6.md) for evidence and limits. The GitHub Actions compatibility matrix was skipped. Production usage and native desktop coverage remain unverified in this run.

## V1 acceptance scenarios

| Scenario                                           | Expected result                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Fresh install and dashboard visit                  | Broadcasting stays off until Connect. Only sample data appears before sharing.                 |
| Connect and open dashboard                         | Browser pairs to the correct room and previews live playback.                                  |
| Change any theme, accent, cover or progress option | Preview and OBS update without a track change. Restore defaults works.                         |
| Close dashboard or restart Spotify                 | OBS works independently of the dashboard. Reconnecting restores saved settings.                |
| Switch tracks, seek, pause and resume              | Timing, marquee, accent and animations match the baseline.                                     |
| Refresh OBS or change theme mid-pause              | Original hide deadline remains intact for all four delay options.                              |
| Disconnect and edit from a paired browser          | OBS clears. Sample preview and configuration editing work. Reconnect uses the latest settings. |
| Reset OBS URL                                      | Old viewers disconnect and the old URL fails. The replacement works.                           |
| Reuse pairing credential or attempt viewer writes  | Unauthorized operations fail without affecting the room.                                       |
| Expired editor session                             | User can pair again through Spotify.                                                           |
| Two tabs edit or a save fails                      | Stale updates cannot silently overwrite new settings. Errors are visible and recoverable.      |
| Upgrade an existing room                           | Local settings migrate once without replacing newer web settings. Verify URL continuity.       |

## Deferred to Studio

V1 excludes freeform canvas editing, drag and drop, layers, custom uploads, multiple overlays, template sharing, accounts and draft/publish workflows. D1 and R2 are outside the initial implementation unless storage requirements change.

Before starting [Studio](boxscast-studio.md), reassess EXP-4 through EXP-6 against the shipped V1 implementation. Reuse pairing, configuration persistence, the publisher, viewer URL management and real-time synchronization where they meet Studio's needs.
