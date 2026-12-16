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

- [ ] Confirm the final dashboard and overlay origin before distributing the extension. Preserve existing room access and OBS URLs if the hostname changes.
- [ ] Review the [Cloudflare deploy workflow](../.github/workflows/void-deploy.yml), deployment target, permissions and CI configuration **before merging to main**. A push to `main` triggers deployment.
- [ ] Verify the production Worker secret `BOXSCAST_RECOVERY_KEY_V1` contains 32 random bytes encoded as 64 hex characters. Keep it separate from local keys, logs and release assets. Retain the original key until all stored viewer links have been re-encrypted.
- [ ] Check Durable Object bindings, migration history and the scheduled cleanup job. Prepare checks for origin restrictions, WebSocket connections, pairing and session persistence.
- [ ] Set up monitoring for errors, requests, CPU, storage and cost. Compare actual usage after rollout with the [Cloudflare forecast](cloudflare-cost.md).
- [ ] Rehearse rolling back the extension to a build with dashboard URL actions. Preserve the V1 room service, storage and recovery key. Older builds can copy revoked URLs from local storage.

**Exit when** the deployment target, recovery material, monitoring and rollback steps have been verified. If the final origin changes, rebuild and retest the candidate.

## RELEASE-3 — Desktop acceptance

Use Spotify Desktop with Spicetify, a separate browser and native OBS Studio. Record OS, Spotify, Spicetify, OBS and obs-browser versions and include the [desktop edge cases](compatibility.md#desktop-checks). Use a private test room and a 480 × 120 Browser Source. Reset URLs only in that room.

- [ ] Install from scratch. Verify the profile menu appears and sharing stays off until Connect.
- [ ] Connect and open the dashboard. Confirm pairing, live playback and a working OBS URL with transparency outside the overlay.
- [ ] Change appearance during playback. Check that preview and OBS update without a track change, including vinyl, elapsed time and remaining time.
- [ ] Switch tracks, pause, resume and seek. Refresh OBS during a pause and verify the original hide deadline.
- [ ] Restart Spotify and OBS separately. Check automatic reconnection, saved settings and URL continuity.
- [ ] Interrupt the network and restore it. Check recovery without duplicate playback updates.
- [ ] Close Spotify and edit settings in a paired browser. Reconnect and confirm OBS receives the latest settings.
- [ ] Reset the test OBS URL. Verify the old source disconnects, the revoked URL fails and the replacement works.
- [ ] Upgrade an existing room. Verify one-time migration preserves the viewer URL and any newer dashboard settings.
- [ ] Stream for 2–4 hours. Record memory use, playback drift and any unexpected disconnects.

**Exit when** the full Spotify → dashboard → OBS workflow passes on desktop and any release-blocking findings are resolved.

## RELEASE-4 — Publish V1

1. [ ] Merge `experiment/boxscast` into `dev`. Prepare the final README badges, installation note and changelog date. Run a final Sol review against `main` and verify any fixes.
2. [ ] Merge the reviewed candidate into `main` and confirm the production deployment succeeds. Roll out the Worker and dashboard before distributing the extension.
3. [ ] Run `vpx tests/rooms.ts <production-origin>` against the deployed HTTPS origin. This creates two private test rooms. Verify the privacy page, cleanup schedule, pairing, URL recovery, playback, saved appearance and existing OBS URL continuity. Stop publication if the smoke test fails.
4. [ ] Push tag `v1.0.0` on the verified production commit. Confirm the release workflow publishes the notes and attaches only `boxscast.js` and `boxscast.js.sha256`.
5. [ ] Download the published file through the README link, verify its checksum and install it. Check that an older hosted build detects the stable release and the current build shows no update notice. Local builds skip automatic checks.
6. [ ] Check deployment errors and Cloudflare usage after rollout. Record the release URL, commit and verification results.

**Exit when** users can download the published extension, connect to the hosted dashboard and display live playback in OBS.

## After V1

Defer Spicetify Marketplace distribution, a one-command installer, automatic installation of updates, additional themes, BPM-synced vinyl, advanced customization and the [Boxscast Studio experiment](boxscast-studio.md) until after V1 is stable.
