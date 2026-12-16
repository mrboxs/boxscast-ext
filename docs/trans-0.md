# TRANS-0 — Baseline and V1 decisions

This is the implementation contract for [Boxscast V1](boxscast-v1.md) on top of Phase 5C (`b077f41`). TRANS-0 adds regression coverage and records decisions. The runtime still uses the legacy protocol. Begin runtime changes in TRANS-1.

## What Phase 5C does today

| Boundary                                    | Observed behavior                                                                                                                                                                                                                             | Migration consequence                                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [Extension](../extension/index.ts)          | Reads the player on song, pause and progress events and every second. Only Spotify tracks with a duration are eligible. The origin scopes the session, enabled flag and appearance in Spotify local storage.                                  | Preserve opt-in, filtering, clipping of progress and 512-character text limits. A disconnected web preview uses sample data.           |
| [Appearance](../shared/appearance.ts)       | Missing or invalid local data falls back to defaults. Changing a preference saves locally and forces playback after 150 ms.                                                                                                                   | A fallback value is not proof the user saved a preference. Preserve the original raw value until migration is acknowledged.            |
| [Playback](../shared/playback.ts)           | Skip ordinary progress. Publish at 1.5 s drift, every 30 s while playing, on metadata or state changes and on forced sync. A hidden pause emits one clear.                                                                                    | Retain interpolation, immediate seeks and silence during idle. Move hide decisions to the display.                                     |
| [Room](../routes/rooms/%5Bid%5D.ws.ts)      | A single publisher owns the ephemeral snapshot. Increasing sequence numbers order updates per connection. Room receipt time replaces the device clock. Late viewers receive projected position and snapshot age. Disconnect clears the track. | Keep sequence, position and age independent of configuration. Replacing a publisher must not clear its successor.                      |
| [OBS](../src/App.tsx)                       | A playing snapshot expires at the earlier of 65 s since receipt by the room or 1.5 s past the projected end. A mounted viewer remembers the start of a pause.                                                                                 | A forced legacy update refreshes snapshot age, so a newly joined viewer can lose elapsed pause time. Carry pause age separately in V1. |
| [Authentication](../routes/api/sessions.ts) | Session creation returns both credentials once. The room stores SHA-256 hashes. The OBS fragment carries the viewer token. Publisher rotation invalidates existing viewer sockets and replaces the local token.                               | A hash cannot recover a copyable URL. Preserve the hash for authentication and add recovery separately.                                |
| [Retention](../server/retention.ts)         | Last authenticated disconnect sets a 90-day deadline. The 15-minute sweep checks up to 40 entries, rechecks current deadlines and active peers, then deletes all room storage if due. Older rooms enter the index on disconnect.              | Keep all V1 state under the same room lifecycle.                                                                                       |

Preserve the existing guardrails in compatibility tests. Authentication has an 8-second deadline, four pending slots and eight viewer slots. A replacement closes the old publisher with 4409. The publisher limit is 20 messages per second and URL reset has a five-second cooldown. The [client](../shared/connection.ts) retires stalled handshakes after 15 seconds and retries transient failures. Codes 4401, 4403, 4409 and 1007 stop retries.

## TRANS-1 and TRANS-2 contracts

Keep the [V1 document shape](boxscast-v1.md#data-contracts). Validate schema version 1 and the entire existing Appearance shape. Reject unknown configuration fields or versions without overwriting saved data. Render with independent track and appearance inputs. Keep the legacy wire adapter outside the renderer.

Use the existing Void room and its storage. A missing document yields defaults at revision 0 without creating a record. A saved default is a real document at revision 1 or higher. Only a successful write increments the revision. Server time supplies updatedAt.

| Message          | Contract                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth             | Existing token plus optional protocol version. Omission means legacy. Explicit version 2 opts into separate messages. Reject unsupported versions. |
| ready            | Return role and negotiated version. A V1 client must detect an older server before sending new messages.                                           |
| config.snapshot  | Send revision, config and updatedAt (null for revision 0) before first playback, including idle rooms and reconnects.                              |
| publisher.status | Send connected to editors on join, reconnect and publisher presence changes. A null track alone can mean unsupported content.                      |
| playback         | Publisher sends sequence and nullable metadata only. Subscribers receive projected track, ageMs and pausedForMs when paused.                       |
| config.update    | Editor submits requestId, baseRevision and the full validated config. Serialize compare-and-write in a storage transaction.                        |
| config.updated   | Broadcast committed snapshots to subscribers. Ignore stale revisions. Broadcasts never acknowledge a pending write.                                |
| config.saved     | Reply only to the writer with requestId and committed revision. Only a matching acknowledgement completes the pending save.                        |
| config.conflict  | Return requestId and the current snapshot to the stale writer. Preserve local edits for explicit retry or discard.                                 |

Allow one save in flight per editor, coalesce color changes for 150 ms and retain later edits while awaiting acknowledgement. After interruption, read the current revision before retrying. Never replay a stale write blindly. A configuration change while idle must leave OBS empty.

Track pause start on the publisher attachment using room time. Preserve it across same-track paused updates, seeks, viewer reconnects and theme changes. Reset on resume, track change, clear or publisher disconnect. A fresh publisher starts a new timing epoch. For a finite delay hide when pausedForMs reaches the delay. Never keeps the track visible. Re-evaluate immediately on delay changes without requesting new playback. Keep playback out of durable configuration and avoid periodic storage writes.

## TRANS-3 access contract

Use three roles. Only the publisher sends playback and initiates pairing. Only editors change configuration, copy or reset the URL and revoke editor sessions. Viewers receive playback and appearance only. Enforce roles on the server for every operation, including after asynchronous work.

1. A connected publisher requests pairing explicitly. Issue one opaque random grant per room, valid for 60 seconds. Store its digest, expiry and publisher connection identity. Invalidate it on replacement, disconnect or another request.
2. Open the dashboard with the grant in the URL fragment. Strip it from history immediately. Exchange via same-origin POST with the room ID. Atomically verify and consume the grant, rejecting replay, wrong room and expiry. Do not send the publisher token to the browser.
3. Set a room-bound HttpOnly, SameSite=Strict session cookie, Secure in production. Store only the session digest and absolute expiry in the room. Use a 30-day lifetime and at most four browser sessions, revoking the oldest on overflow. Pair again after expiry. Logout revokes the current session. Allow revoking all paired browsers from a valid editor.
4. Exchange the cookie for a single-use 30-second editor socket ticket via same-origin POST. Bind it to the room and session. Validate the ticket at auth and recheck session validity on mutations and before delivery. Revoke open editor connections on logout or expiry. Do not consume viewer slots.
5. Require the exact dashboard origin on browser mutation and ticket endpoints. Keep Spotify origin allowances limited to publisher operations. Rate-limit grants, exchanges and writes. Return sensitive responses with no-store and exclude credentials from logs and query strings.

An authenticated, unexpired editor counts as room activity like a viewer. Expired sessions, unused tickets and cookies alone cannot keep a room alive. Prune expired entries on access and use the existing cleanup index for room deletion. Bound session records and tickets per room.

### Copying the same OBS URL with Spotify offline

Keep the current viewer digest for socket validation. Store a separate encrypted copy for authorized recovery, using AES-GCM with a fresh nonce, room ID and viewer generation as authenticated data, and a versioned Worker secret outside room storage. Use a separate local secret in development. Provision it before enabling recovery. Keep old key versions until their records have been rewrapped.

- For an existing room, accept its current viewer token once from the authenticated publisher during migration. Verify the digest against the active generation before storing the encrypted copy. Never replace an existing generation with a stale local value.
- For new rooms, create the encrypted copy alongside the digest. A paired editor can request the current URL on demand through a same-origin authenticated endpoint even with Spotify closed. Do not include it in snapshots or persist it in dashboard storage.
- On confirmed reset, commit the new digest, ciphertext, generation and cooldown together, then disconnect old viewers. Notify editor tabs to invalidate cached links. Serialize rotation against imports. A failed write leaves the prior URL valid.
- If recovery is unavailable, keep the working viewer URL valid. Offer re-pairing with the original extension or an explicit reset with a warning. Never silently replace the link. Document the new recoverable storage and session lifetimes in the privacy policy before rollout.

## Migration, compatibility and rollback

1. Ship dual-read support first. Keep old messages unchanged for clients without protocol negotiation. Use embedded appearance only while no saved configuration exists. The first saved revision takes precedence immediately, even during migration. A new publisher encountering a legacy server stays in compatibility mode or requests an upgrade before migration.
2. Deploy the dashboard and access endpoints before removing extension controls. On first upgraded connection, import the credential and any valid locally saved appearance via a dedicated publisher migration operation. Initialize configuration only if absent, including when an editor races the import. Switch Copy and Reset to dashboard actions before enabling editor resets for that room. Record migration completion separately from revision. Acknowledge idempotent retries.
3. Keep legacy settings and credentials locally through the rollback window. Re-emit the current track with saved appearance to legacy viewers on edits. For paused legacy snapshots set ageMs to pausedForMs, including after seeks and reloads. For playing tracks preserve snapshot age. Legacy publishers can still clear a paused track early. Require the upgraded publisher for full pause behavior and editor-only rotation. Reject legacy rotation on migrated rooms.
4. Keep the adapter for the V1 release and at least one subsequent compatible release. Test old and new publisher/viewer combinations, stale local data, partially completed imports, explicit defaults, revocation and reconnects before retiring it.
5. Roll back only to builds that retain dashboard URL actions. Older extensions can copy revoked tokens from local storage after a reset. Keep the dual-read room service and existing keys. Disable new imports and writes during recovery. Preserve revisions and encrypted credentials. Verify existing viewer URLs, playback and configuration before resuming writes. A Phase 5C-only server cannot provide dashboard access or restore a rotated token from a digest.

## Local regression run

Use a dedicated checkout with no production credentials. Configure a [local viewer recovery key](self-hosting.md#viewer-recovery-key) before running the room checks. Run from the repository root. The origin override matters because the default extension build targets the hosted service. These commands use synthetic data and do not install an extension or deploy a Worker.

```sh
vp install
vp check
vp test
export BOXSCAST_ORIGIN=http://127.0.0.1:5173
vp run build
vpx tests/bundle.ts
vpx tests/visual.tsx
vp run dev
```

Once Void reports ready, run `vpx tests/rooms.ts` in another terminal, then stop the server. Use the default loopback address so the local limits suite runs. Keep local room storage isolated from production.

- [Unit tests](../tests/playback.test.ts) cover interpolation, drift, pause deadlines, forced updates and expiry. [Retention tests](../tests/retention.test.ts) exercise deadline rechecks and cleanup.
- [Bundle checks](../tests/bundle.ts) exercise the built extension, restored preferences, unsupported content, opt-in and reconnect. Move the legacy appearance assertion to the migration adapter when switching publisher protocols.
- [Room checks](../tests/rooms.ts) exercise real local sockets, idle snapshots, role restrictions, rotation, replacement, reload and limits.
- [Visual comparison](../tests/visual.tsx) is an optional local check using Chromium 159 on Linux at scale 1, the built CSS and bundled Inter. Set CHROMIUM to override the executable. The [baseline](../tests/overlay-themes.png) stacks five 480 × 120 cards in theme order, paused at 0:45 of 3:00 with fallback artwork. Compare dist/overlay-themes.png manually if browser or platform rendering differs. Only run `vpx tests/visual.tsx --update` after reviewing an intentional visual change.

The static fixture cannot exercise image loading, animation, live Spotify or OBS compositing. Keep the [desktop checks](compatibility.md#desktop-checks) for integration sign-off.
