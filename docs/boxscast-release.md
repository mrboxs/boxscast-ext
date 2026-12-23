# Boxscast V1 release plan

**Target** — Publish `v1.0.0` with a downloadable Spicetify extension, a hosted dashboard and a working OBS overlay. Keep the feature set fixed while preparing the release.

**Baseline** — After PR #10 (`487c7f7`), the [V1 implementation](boxscast-v1.md), branding, dashboard and extension polish are complete. The latest Sol review approved the changes and 75 automated tests passed. The [local test results](compatibility.md#desktop-coverage) cover a simulated player, a local Worker and Chromium. Native OBS and production still need verification. The package version at that point was `0.0.0`.

Use this checklist to track remaining work. Record the commit, environment, results and any unresolved issues for each verification run.

## RELEASE-0 — Release preparation

- [x] Set the [package version](../package.json) to `1.0.0` and verify the popup displays `v1.0.0`.
- [x] Create `CHANGELOG.md` with the first public release entry and upgrade notes.
- [x] Update the [README](../README.md) for public installation. Add release, download and license badges.
- [x] Add screenshots of the Spotify popup, dashboard and example overlays. Use sample data and hide private URLs, grants and credentials.
- [x] Review the [privacy policy](../PRIVACY.md), [MIT license](../LICENSE) and third-party notices in the distributed build.
- [x] Repeat the [local checks](compatibility.md#reproduce-locally) on the release candidate. Verify the production bundle targets the intended HTTPS origin and contains no local endpoints or development credentials.

**Verified 17 December 2026** on Linux, branch `release/v1-preparation` based on `c10d4f2`. The [changelog](../CHANGELOG.md) and [installation guide](../README.md#install) label V1 as unpublished. Chromium rendered the production popup through the installed Spicetify wrapper and the built web UI with simulated playback. The popup showed `v1.0.0` and the dashboard masked the OBS URL.

The production extension targets `https://boxscast-ext.isntboxs.workers.dev`. Checks covered both bundles, the local Worker, static overlay themes, privacy and license routes, bundled notices and absence of local credentials in public assets. Verify the final origin again in RELEASE-2. Native desktop acceptance remains in RELEASE-3.

## RELEASE-1 — Distribution

- [x] Prepare a GitHub Release workflow triggered only by version tags. Keep the GitHub Actions compatibility matrix disabled to limit costs.
- [x] Check that the tag matches the package version. Build with `vp run build:extension` and verify with `vpx tests/bundle.ts`.
- [x] Prepare `dist/extension/boxscast.js` and its SHA-256 checksum as release attachments. Exclude the loopback build.
- [x] Prepare release notes, a direct download link and installation instructions for Windows, Linux and macOS. Explain how to locate the active Extensions directory, copy the file, enable Boxscast and apply Spicetify.
- [x] Rehearse installation from the candidate file on a clean profile without cloning or building the repository. Check the checksum and the installed version.

Run `vpx scripts/prepare-release.ts v1.0.0` from the repository root after `vp install` to rehearse locally. Inspect the two attachments and `release-notes.md` in `dist/extension/`. The [release workflow](../.github/workflows/release.yml) uses the notes as the release description.

**Verified 17 December 2026** on Linux, branch `release/v1-distribution` based on `2ed8ae7`. A clean build produced an identical bundle. An empty Spicetify 2.46.7 profile installed the verified download on an isolated Spotify 1.3.12.2781 copy. The installed file passed SHA-256 verification and its popup showed `v1.0.0` in Chromium with simulated playback. Public tagging, publication and live update checks remain in RELEASE-4.

## RELEASE-2 — Production readiness

- [x] Confirm the final dashboard and overlay origin before distributing the extension. Preserve existing room access and OBS URLs if the hostname changes.
- [x] Review the [Cloudflare deploy workflow](https://github.com/mrboxs/boxscast-ext/blob/82962f9f0bcea13a92c8c17889d80fc6e95b357b/.github/workflows/void-deploy.yml), deployment target, permissions and CI configuration **before merging to main**. A push to `main` triggers deployment.
- [x] Verify the production Worker secret `BOXSCAST_RECOVERY_KEY_V1` contains 32 random bytes encoded as 64 hex characters. Keep it separate from local keys, logs and release assets. Retain the original key until all stored viewer links have been re-encrypted.
- [x] Check Durable Object bindings, migration history and the scheduled cleanup job. Prepare checks for origin restrictions, WebSocket connections, pairing and session persistence.
- [x] Set up monitoring for errors, requests, CPU, storage and cost. See [usage checks](cloudflare-cost.md#rollout-monitoring).
- [x] Rehearse rolling back the extension to a build with dashboard URL actions. Preserve the V1 room service, storage and recovery key. Older builds can copy revoked URLs from local storage.

**Verified 17 December 2026** on Linux, branch `release/v1-production-readiness` based on `9771ba4`. The live Worker and bundle both use `https://boxscast-ext.isntboxs.workers.dev`. Keep this hostname to preserve origin-scoped credentials and OBS links. GitHub Actions has a dedicated account-scoped Workers Scripts Write token. Only pushes to `main` deploy. The token read the live bindings, secret names and 15-minute schedule. No V1 code was deployed.

- **Recovery.** The Worker had no secrets. A new 32-byte random key was backed up privately outside the repo, checked against the local key and installed through Void. The binding is present. Run `vpx void env check --remote` from `apps/backend` after connecting to Cloudflare. This checks names only. The V1 Worker validates the format at runtime. Never regenerate the key during deploy or rollback.
- **Storage.** The [lockfile](../apps/backend/void.lock.json) retains the original `void-ws-v1` migration from `a285c29`. All ten live versions exported the same SQLite class, `RoomsIdWs`. Cloudflare did not report a migration tag. Preserve the existing namespace and stop deployment if asked to recreate it. The local scheduled cleanup returned HTTP 200.
- **Smoke test.** The two-room test passed on loopback with the V1 Worker, including origin rejection, pairing, offline saves, editor reconnect, URL recovery and revocation. Limit tests run only without an origin argument. Repeat against production in RELEASE-4.
- **Extension rollback.** Build `487c7f7` in an isolated checkout with `vp install`, `vp run build:extension` and `vpx tests/bundle.ts`. Replace only the extension, keep the profile and run `spicetify apply`. Reopen the dashboard and verify **Copy OBS URL** returns the current link. In a simulated Spicetify session against the local V1 Worker, this build recovered the replacement URL after a V1 reset. Keep the V1 backend, data and key in place.

## RELEASE-3 — Desktop acceptance

Use Spotify Desktop with Spicetify, a separate browser and native OBS Studio. Record OS, Spotify, Spicetify, OBS and obs-browser versions and include the [desktop edge cases](compatibility.md#desktop-checks). Use a private test room and a 480 × 120 Browser Source. Reset URLs only in that room.

- [x] Install from scratch. Verify the profile menu appears and sharing stays off until Connect.
- [x] Connect and open the dashboard. Confirm pairing, live playback and a working OBS URL with transparency outside the overlay.
- [x] Change appearance during playback. Check that preview and OBS update without a track change, including vinyl, elapsed time and remaining time.
- [x] Switch tracks, pause, resume and seek. Refresh OBS during a pause and verify the original hide deadline.
- [x] Restart Spotify and OBS separately. Check automatic reconnection, saved settings and URL continuity.
- [x] Interrupt the network and restore it. Check recovery without duplicate playback updates.
- [x] Close Spotify and edit settings in a paired browser. Reconnect and confirm OBS receives the latest settings.
- [x] Reset the test OBS URL. Verify the old source disconnects, the revoked URL fails and the replacement works.
- [x] Upgrade an existing room. Verify one-time migration preserves the viewer URL and any newer dashboard settings.

**Verified 17 December 2026** on `release/v1-desktop-acceptance` at `f2d027e`. The [native desktop run](compatibility.md#desktop-coverage) passed against a local Worker. Acceptance covers functional behavior with no minimum streaming duration. Production verification remains in RELEASE-4.

## RELEASE-4 — Publish V1

1. [x] Merge `experiment/boxscast` into `dev`. Prepare the final README badges, installation note and changelog date. Run a final Sol review against `main` and verify any fixes.
2. [x] Before merging, confirm live playback in a private OBS source on the current production service. Keep its URL private and unchanged, and retain the publisher profile. Merge the reviewed candidate into `main` and confirm the production deployment succeeds. Roll out the Worker and dashboard before distributing the extension.
3. [x] Run `vpx tests/rooms.ts <production-origin>` against the deployed HTTPS origin. This checks pairing, URL recovery, playback and saved appearance in two new rooms. Separately, reconnect the original publisher, refresh the pre-deploy OBS source and verify a track change without replacing its URL. Check the privacy page and cleanup schedule. Stop publication if any check fails.
4. [x] Push tag `v1.0.0` on the verified production commit. Confirm the release workflow publishes the notes and attaches only `boxscast.js` and `boxscast.js.sha256`.
5. [x] Download the published file through the README link, verify its checksum and install it. Check that an older hosted build detects the stable release and the current build shows no update notice. Local builds skip automatic checks.
6. [x] Check deployment errors and compare the first full day of usage with the [Cloudflare forecast](cloudflare-cost.md#rollout-monitoring). Record the release URL, commit and verification results.

**Published 17 December 2026 (WIB)** · [v1.0.0](https://github.com/mrboxs/boxscast-ext/releases/tag/v1.0.0) · [42e0fd5](https://github.com/mrboxs/boxscast-ext/commit/42e0fd5bccd60db5d1586b94669e3d2983a320ad) · [Deployment](https://github.com/mrboxs/boxscast-ext/actions/runs/49889835079) · [Release workflow](https://github.com/mrboxs/boxscast-ext/actions/runs/49890383747)

- Sol approved the Node version fix in round two. The first deployment stopped before upload. Pinning the existing Workers subdomain visibility, preview access and empty routes allowed Void to deploy without changing the hostname or storage.
- The first production check reached the older publisher handshake during rollout. After the V1 dashboard became available, the two-room test passed. The original private OBS Browser Source showed both test tracks after refresh with pairing support confirmed. The privacy page, recovery binding and 15-minute cleanup schedule were present.
- The README download matched the published SHA-256 and local build byte for byte. An isolated Spicetify installation retained those bytes. With a simulated player, the older hosted bundle displayed the live GitHub update and V1 did not. The installed V1 bundle paired with production, recovered the original URL and rendered in native OBS.
- The initial one-hour window included rollout traffic and showed 107 Worker requests with zero Worker errors. Durable Objects reported three client disconnects and no CPU, memory or fatal internal errors. The [first 24 hours](cloudflare-cost.md#v1-first-day-results) showed zero Worker errors and no resource failures. The latest deployment served 100% of traffic. Cloudflare recorded 95 successful cleanup runs out of 96 expected. One slot remains unconfirmed.

## RELEASE-5 — Spicetify Marketplace

- [x] Prepare the root [manifest](../manifest.json), preview, [Marketplace guide](../marketplace/README.md) and manual installation fallback.
- [x] Validate the manifest against the [Marketplace schema](https://github.com/spicetify/marketplace/blob/0bd5f54/src/logic/Schemas.ts). In a local Git remote, verify that the distributed `v1.0.0` matches the GitHub asset and hosted build byte for byte, a repeat sync creates no commit, a guide change publishes and an invalid checksum leaves the branch unchanged.
- [ ] Merge to `main` and confirm **Sync Spicetify Marketplace** publishes the existing stable release to the `marketplace` branch. Compare the SHA-256 of `https://cdn.jsdelivr.net/gh/mrboxs/boxscast-ext@marketplace/boxscast.js` with the release checksum.
- [ ] Once the script and listing assets resolve, add the [required topic](https://github.com/spicetify/marketplace/wiki/Publishing-to-Marketplace) with `gh repo edit mrboxs/boxscast-ext --add-topic spicetify-extensions`.
- [ ] Find Boxscast under **Marketplace → Extensions**. With the manual copy disabled, install, reload Spotify, check the popup version, connect and verify playback in OBS. Uninstall and confirm the menu entry disappears after reload.

Each successful stable release runs the same [sync workflow](../.github/workflows/marketplace.yml). It downloads the latest published JS and checksum, verifies the bytes and updates only the distribution branch. If sync fails, fix the cause and run **Sync Spicetify Marketplace** manually from `main`. No new tag is needed. Allow time for the CDN and Marketplace to refresh.

## After V1

Defer a one-command installer, automatic installation of updates, additional themes, BPM-synced vinyl, advanced customization and the [Boxscast Studio experiment](boxscast-studio.md) until after V1 is stable.
