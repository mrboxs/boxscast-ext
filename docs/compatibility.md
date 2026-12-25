# Testing Boxscast

## Reproduce locally

Run these checks from the repository root with Node 26.12.1, Bun 1.4.5 and Chromium. Stop local dev servers first. Set `CHROMIUM` to the browser executable if it is outside `/usr/bin/chromium`. CI uses Chrome for Testing 159.0.8154.112 on Linux.

```sh
vp install --frozen-lockfile
vp check
vp test
vp run build
vp run test:bundle
vp run build:extension:local
vpx tests/bundle.ts --local
vpx scripts/ci/worker.ts backend
vpx scripts/ci/worker.ts web
vp run test:workers backend
vp run test:workers web
vp run test:visual
vp run test:upgrade
```

The build regenerates types and runs TypeScript across the workspace. The bundle tests simulate Spicetify and WebSocket events. The Worker checks inspect the generated deployment configuration, then run the real compiled handlers in Miniflare. Both Worker suites use the built-in `WEBSITE` binding. The backend suite exercises the room protocol. The web suite adds SSR, hydration, [browser continuity](../tests/continuity.ts), two-tab editing and OBS tests.

The visual test compares all 13 themes rendered with the compiled Start styles and fonts against the [pinned PNG](../tests/overlay-themes.png). A mismatch leaves the candidate under `dist/overlay-themes.png`. Run the [desktop checks](#desktop-checks) separately.

### Upgrade and rollback

Run `vp run build` with the hosted extension origin. Then run `vp run test:upgrade`. Use a full clone containing the original [M0 commit](m0-compatibility-baseline.md) at `82962f9` and Marketplace commit `0a18920`. The [test](../tests/upgrade.ts) exports the old source into a temporary directory, installs its frozen dependencies and builds it there. Allow about 1 GiB of temporary space for that second build. To reuse a trusted M0 build, pass the **extracted directory** containing `.cloudflare/output/v1` as the argument. Verify the archive against the M0 SHA-256 before extracting it.

The test starts a loopback server with fresh storage and a random key. It checks the released JavaScript against its published checksum. A [Chromium profile](../tests/publisher.ts) supplies the Spicetify menu and player, maps the hosted bundle's network calls to the local Worker and blocks external update requests. The extension retains its hosted storage keys. The original editor profile, bookmark and OBS URL survive each transition.

| Stage                          | What must pass                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Released V1 on M0              | Create a room from the extension, pair the dashboard, start playback and save a theme.                             |
| Start with the original API    | A test router keeps the original API and sockets. Reuse the existing cookie and pair a separate browser.           |
| Start on the relocated backend | Check the original bookmark, publisher, saved theme and OBS URL through the real website binding.                  |
| Rebuilt extension              | Reopen the same room from browser storage, pair a fresh editor and confirm a new save in a viewer without cookies. |
| Legacy publisher               | In a second room, play legacy events and upgrade twice. Migrate once and retain the newer dashboard settings.      |
| Website rollback               | Bind the archived website in the harness, retain the new backend and save another change.                          |
| Worker rollback                | Restore M0 with its own assets and verify it can still read and edit the same room.                                |

The harness compares the Worker name, bindings, exports and schedule across builds. Each visit checks the exact copied viewer URL, fresh playback and saved appearance. No production secret, live Worker or developer room is needed. For a staging rehearsal, use [the deployment procedure](deployment.md#before-cutover) with separate resources.

### Workspace commands

Use Bun 1.4.5 and the root lockfile. Installation runs `void prepare` for both Workers and `tsr generate` for the website before the first check. To regenerate missing types and check all TypeScript projects without building, run `vp run typecheck`. From a workspace directory, use `vp run -w <task>` to run a root task.

| Root command                                              | Current behavior                                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `vp run dev`                                              | Build the local extension and serve Start, APIs, WebSockets and HMR on one loopback origin.                   |
| `vp run dev:backend`                                      | Run only the native Worker and its proxy. Use with `dev:web` in another terminal to skip extension packaging. |
| `vp run dev:web`                                          | Run Start on port 5174 (5175 when the native Worker uses 5174).                                               |
| `vp run build`                                            | Type-check all workspaces and build the hosted extension and both Workers.                                    |
| `vp run build:backend`                                    | Build the native Worker and regenerate its types.                                                             |
| `vp run build:web`                                        | Build the private Start Worker, browser assets and licenses.                                                  |
| `vp run preview`                                          | Serve both compiled Workers with disposable room storage.                                                     |
| `vp run build:extension` / `vp run build:extension:local` | Produce the hosted or loopback bundle in `dist/extension` or `dist/extension-local`.                          |

The workspace manifests and TypeScript projects live in `apps/{web,backend,extension}` and `packages/shared`. The website owns its React components, styles and [license aliases](../apps/web/website-assets.ts). [Bun hoists](../bunfig.toml) shared tooling and the React runtime used by the visual tests.

### Native Void backend

[The backend workspace](../apps/backend/package.json) owns the public API and room Worker. Run Void commands such as `vpx void info --json` from `apps/backend`. From the repository root, run `vp -C apps/backend run codegen` to regenerate types in `apps/backend/.void`. The [manual backend workflow](../.github/workflows/deploy-backend.yml) targets this workspace. See [deployment and rollback](deployment.md).

The [dev proxy](../apps/backend/vite.config.ts) keeps native paths on Void and forwards website requests to Start. Only the backend reads the local recovery key. Production retains the [pinned assets](../scripts/ci/m0-assets.json) for tabs opened before the switch.

To test an upgrade without a browser, run `vpx tests/rooms.ts --restart` from the candidate checkout against the original local Worker. At the prompt, stop the server and start the candidate with the same key, storage and loopback port. Press Enter when it is ready. The test uses the original editor cookie to fetch a new ticket, checks the saved configuration and recovers the original OBS URL before testing revocation. Use disposable local rooms. Passing an explicit origin skips the loopback-only checks, including limit tests.

### TanStack Start integration check

The [Start routes](../apps/web/src/routes/) use the same public paths as V1. The [middleware](../apps/backend/middleware/website.ts) reserves `/api` and `/rooms` for native Void, including errors and upgrades. The required `WEBSITE` binding forwards pages, assets and response streams to Start. A missing binding blocks release.

1. Set the [local key](#local-worker) and run `vp run dev`. Wait for both servers. Open `http://127.0.0.1:5173/` and use the same origin for the local extension. Set `VITE_BOXSCAST_LOCAL_PORT` before starting to override 5173. Only the native server needs the recovery key. The [Vite proxy](../apps/backend/vite.config.ts) forwards pages, assets and the `/__start_hmr` socket to the internal Start server.
2. Stop development, run `vp run build` and then `vp run preview`. The [preview](../scripts/preview-start.ts) reads both Cloudflare builds into Miniflare and binds `WEBSITE` to `boxscast-web`. It uses disposable rooms, a random key and no external Worker registry. Rebuild before previewing changed code.
3. In another terminal run `vp run test:start` against each mode. This [Chromium check](../tests/start.ts) covers server HTML, assets, hydration, theme storage, client navigation, reloads, history, license notices, transparent OBS output and a streamed POST to `/start/check`. Run `vpx tests/continuity.ts` for pairing, editor cookies and playback. Run the [dashboard](#dashboard-editing) and [viewer](#obs-viewer) checks before `vpx tests/rooms.ts`. The room suite exercises rate limits, so run it last.

The landing page and privacy policy render on the server. Open **Preview themes** to check the client-only sample at `/dashboard`. It needs no room. Start owns the [dashboard](../apps/web/src/features/dashboard/) and [appearance controls](../apps/web/src/features/appearance/). Open **Licenses** for plain text. In the compiled preview, follow the final URL and check for TanStack Start in the bundled notices. Development shows the build command instead.

Using the compiled website as a Void auxiliary Worker returned HTML 404s for its JS. Running Start in front of native Void also redirected a rejected room upgrade. The native server therefore owns the public port. Development exercises Start's Vite server while the compiled preview exercises an actual Worker service binding.

#### Independent web rollout rehearsal

`vp run build:web` rebuilds only the website. The [web config](../apps/web/void.config.ts) disables public URLs and declares no room resources, secrets or schedules. Use the [website workflow](../.github/workflows/deploy-web.yml) to rehearse a deployment through an isolated backend. Follow the [deployment guide](deployment.md) before changing any public route.

For a manual rehearsal, save the current release's fingerprinted files from `apps/web/dist/client/start/assets/` outside the build tree. On a clean checkout dedicated to the web release, put those files in the ignored `brand/web/start/assets/` before building. Both sites use [the same public directory](../brand/web/), so keep retained chunks out of backend builds. Vite copies them alongside the new chunks. Keep only the release assets that are still needed. For a rollback build, include the candidate's assets alongside the restored server. A plain rebuild drops retired URLs and can break open tabs.

In the M5 rehearsal, two Miniflare instances shared an isolated registry. Replacing only the web build and rolling it back kept the same publisher and viewer sockets delivering playback. Both generations of retained JS and CSS returned 200. With a failing web handler, `/start/` returned 503, V1 still served the dashboard, session creation succeeded and the same sockets delivered another update. See the [M11 staging record](deployment.md#staging-rehearsal) for the subsequent Cloudflare deployment and rollback.

### Shared contracts

Import the [shared package](../packages/shared/package.json) through its named subpaths. The Worker, browser and extension use the same `@boxscast/shared/protocol` schemas. Server rendering can import `@boxscast/shared/playback` without opening a socket. The [SSR test](../tests/shared-ssr.test.ts) checks this in Node.

The website and extension import `@boxscast/shared/connection`, which loads the [browser route declaration](../packages/shared/browser.d.ts) at type-check time. Only the backend loads generated Void bindings. After `void prepare`, the [backend type check](../apps/backend/room-types.ts) compares the [client contract](../packages/shared/room-types.ts) with the generated route and the room schema in both directions.

### Spicetify extension

The [extension workspace](../apps/extension/package.json) owns its [Spicetify types](../apps/extension/globals.d.ts) and [Pack configuration](../apps/extension/vite.config.ts). Run these commands from the repository root to test both bundles without building the website or starting a Worker.

```sh
vp -C apps/extension run typecheck
vp run build:extension
vp run test:bundle
vp run build:extension:local
vp run test:bundle --local
```

Only the official hosted build checks GitHub for updates. To rehearse a release locally, unset `BOXSCAST_ORIGIN` and run `vp -C apps/extension run release v1.0.0` with the tag matching the [root version](../package.json). The script writes the hosted bundle, checksum and release notes to `dist/extension`. Only the [tag workflow](../.github/workflows/release.yml) publishes them.

### VS Code on Windows

The default `tsrs` launcher works on macOS and Linux. On Windows, run `vp install` and set `js/ts.tsdk.path` in [`.vscode/settings.json`](../.vscode/settings.json) to the folder containing `tsgo.exe`.

- **x64** — `./node_modules/@tsrs/win32-x64`
- **ARM64** — `./node_modules/@tsrs/win32-arm64`

Reload VS Code and select the workspace SDK when prompted. Keep this machine-specific change out of commits.

## Local Worker

Install [Vite+](https://viteplus.dev/) and run `vp install` from the repository root before starting the Worker.

1. Set `BOXSCAST_RECOVERY_KEY_V1` once in the ignored root `.env`. Generate a local value with `openssl rand -hex 32`. Keep the production key separate. Installation links `apps/backend/.env` to the root file and preserves any existing backend file. Run `vpx void env check` from `apps/backend` to verify local settings.
2. Run `vp run dev` to build `dist/extension-local/boxscast.js` and start the Worker at `http://127.0.0.1:5173`. If you change `VITE_BOXSCAST_LOCAL_PORT`, restart the server and reinstall the local bundle.
3. In a second terminal, run `vp run test:local` to check the bundle, viewer revocation, reconnects and offline edits.
4. For desktop testing, back up the installed extension and follow the [manual installation steps](../README.md#manual-installation) from step 2 using the local bundle. Restore the original file and run `spicetify apply` when finished. Local and hosted rooms have separate credentials.

### Dashboard editing

Run `vpx tests/dashboard.ts` against the integrated dev server or compiled two-Worker preview. Use the same `VITE_BOXSCAST_LOCAL_PORT` as the server and an installed Chromium as in the [continuity check](#browser-continuity-across-a-worker-change). The test creates a disposable room, pairs two browser profiles and opens a second tab. It closes the publisher, drops a save on the way to the Worker and checks reconnect, retry and both conflict choices.

The test also exercises clipboard failures and fallback, reset confirmation and cooldown, single-browser logout and revocation across browsers. It uses an in-memory clipboard and rotates only the disposable room’s OBS URL.

### OBS viewer

Run `vpx tests/overlay.ts` on the same loopback port as the integrated dev server or two-Worker preview. The [viewer check](../tests/overlay.ts) uses Chromium with reduced motion and a disposable room. It blocks cover requests to test the fallback, checks a paused seek across reload, removes the token while connected, revokes the original link and opens its replacement. It compares invalid, revoked and idle frames with a transparent 480 × 120 frame.

For a native comparison, save the Browser Source in a private OBS scene over a solid color. Use a persistent local room, recovery key and origin across the [Worker change](#browser-continuity-across-a-worker-change). Reopen the same scene without editing the source URL. Verify the background shows through the corners during playback and fills the entire scene when the viewer is idle.

### Browser continuity across a Worker change

Start the [local Worker](#local-worker) and run `vpx tests/continuity.ts` in another terminal. The test uses `playwright-core` with an installed Chromium. Set `CHROMIUM` to the executable's absolute path if it is outside `/usr/bin/chromium`. It saves sample and paired dashboard screenshots under `dist/`.

To compare two builds with the same room, run the following in an interactive terminal.

1. Start with the baseline Worker running. Run `vpx tests/continuity.ts --restart` from the checkout containing the test. Leave that process running throughout the change.
2. Wait for the prompt. The test has paired a browser, saved the Paper theme, checked the copied URL and received playback in a separate 480 × 120 browser context. The publisher socket and pages are closed.
3. Stop the dev server. Start the candidate on the same loopback origin and port, using the **same** local recovery key and persisted Void state (`.void/v3` in V1). For a control run, simply restart the original server.
4. Once the server is ready, press Enter in the test terminal. The original publisher must reconnect without migrating again. The browser must reopen the bookmark without another pairing request. The saved theme, exact OBS URL and new playback must all survive.

The test keeps credentials in memory and calls the copy endpoint with the browser cookie instead of changing the system clipboard. It uses a simulated publisher and a Chromium viewer. Use the [desktop checks](#desktop-checks) for native apps. See the [M0 results](m0-compatibility-baseline.md) for reference screenshots and release hashes.

## Desktop checks

For a disposable desktop rehearsal, pick a free loopback port and use the same `VITE_BOXSCAST_LOCAL_PORT` for the local extension and preview. In a clean checkout, run the following from the repository root.

```sh
export VITE_BOXSCAST_LOCAL_PORT=5487
vp run build:backend
vp run build:web
vp run build:extension:local
vpx tests/bundle.ts --local
vp run preview:desktop
```

Install the local bundle as described in [Local Worker](#local-worker). Confirm the **Local** badge before connecting. The preview starts on Start. Enter `offline` to disconnect the room service while the website stays up, `start` to reconnect. Keep this terminal open throughout the test. Reconnecting keeps the Miniflare instance and random test key. Enter `quit` to discard the test state. Use the [persistent setup](#local-worker) to test across backend process restarts.

Follow the [OBS setup](../README.md#connect-obs) with a private test scene and dedicated room. Resetting its URL revokes existing sources. Keep credentials and private links out of reports. Record OS, Spotify, Spicetify, OBS and obs-browser versions.

Use the [V1 desktop acceptance checklist](boxscast-release.md#release-3--desktop-acceptance) for the full workflow. Include these edge cases during the run.

- Before connecting, open the sample dashboard and confirm no room is created.
- Seek, then refresh the Browser Source. Progress should continue from the new position.
- Choose **Never** and pause for more than 65 seconds. The track should remain visible.
- Turn sharing off during a reconnect. Retries should stop and sharing should stay off after restarting Spotify.
- Refresh the old source after resetting its URL. It should stay blank.

## Desktop coverage

### M13 production continuity

On 25 December 2026, a synthetic publisher sent numbered playback updates to a dedicated production room. This check covered the [M13 release](deployment.md#m13-production-release). The [M12 test](#m12-production-continuity) covers signed-in Spotify and the released Spicetify extension.

The editor paired once on M12. A second tab stayed open while the first reopened the same bookmark after each deployment. The saved theme persisted, and both tabs showed each new save. Chromium and a native 480 × 120 OBS Browser Source displayed the corresponding update after refresh.

| Website | Backend | Saved theme | Viewer     |
| ------- | ------- | ----------- | ---------- |
| M12     | M12     | Paper       | Playback 1 |
| M13     | M12     | Midnight    | Playback 2 |
| M13     | M13     | Paper       | Playback 3 |

The isolated OBS instance restarted once before the website deployment and recovered the same source. It stayed open through both activations with browser hardware acceleration disabled. The viewer URL stayed identical, playback survived a cache-bypassing refresh, and the overlay cleared when the publisher disconnected.

### M12 production continuity

**24 December 2026 · Linux · [production cutover](deployment.md#m12-production-cutover)**. A temporary copy of Spotify Desktop with Spicetify 2.46.7 used the signed-in profile and the released v1.0.0 extension. Its installed bytes matched the [Marketplace checksum](m0-compatibility-baseline.md). The browser and OBS Studio 33.0.3 used separate private test profiles. OBS ran a 480 × 120 Browser Source over a solid color with streaming and recording off.

- On V1, the extension shared live playback and opened the editor from its menu. The test browser exchanged one grant, saved Paper and retained the bookmark and viewer URL privately. Spotify restarted and reconnected before the switch.
- After activation, the original V1 tabs reconnected and the previous script still loaded. The same browser profile reopened the bookmark on Start with the original HttpOnly cookie, Paper and the exact viewer URL. Saving Midnight updated the new viewer and the open V1 editor. Reloading retained the change.
- After the editor and viewer went offline for three seconds, saving Paper again updated both versions. There was one pairing exchange across the entire browser check. Native OBS displayed playback before and after a cache-bypassing refresh of the original source. Turning sharing off made every pixel transparent. Reconnecting restored playback without changing the source.

The test ended with sharing off, the private OBS instance closed and playback restored in the original Spotify installation. The dedicated room verifies this session across the switch. The [24-hour comparison](cloudflare-cost.md#m12-production-comparison) covers broader production behavior.

### Earlier desktop checks

**23 December 2026 · M11 · `5683d63` · Linux (x86-64)**

Spotify Desktop 1.3.12.2781 ran with the signed-in profile, Spicetify 2.46.7 and the local extension in a temporary copy of the installed application. OBS Studio 33.0.3 with obs-browser 2.27.6 ran on a private virtual X11 display. The test routed links from the native Boxscast menu into a disposable Chromium profile and called the editor copy endpoint without changing the system clipboard.

- The sample showed Midnight Lights with sharing off and no room requests. Pairing cleared the fragment and saved Paper. The same 480 × 120 Browser Source showed playback, track changes and transparent corners over a solid color.
- A seek to 47 seconds followed by a source refresh continued from the new position. Pausing hid the card at the 5, 10 and 30 second settings. Never kept it visible past 65 seconds. Resuming restored playback.
- With Spotify closed, the editor saved Midnight. After restarting Spotify, the original bookmark, saved theme and exact OBS URL worked. Cancelling sharing during reconnect left it off after another restart. The original application resumed playback.
- Separate disposable rooms in the [dashboard](#dashboard-editing) and [viewer](#obs-viewer) suites covered URL reset, revocation and transparent reload.

The [Cloudflare rehearsal](deployment.md#staging-rehearsal) used a simulated publisher with native OBS. [GitHub Actions](deployment.md#github-actions-staging-verification) later verified the integrated website at `21a7a2c` through the staging backend. The signed-in playback results above apply to the local build at `5683d63`.

**23 December 2026 · M10 · Linux (x86-64)**

OBS Studio 33.0.3 with obs-browser 2.27.6 reopened the same private scene on M0, Start with the relocated backend and the V1 fallback on that backend. The test used a virtual X11 display, software rendering, a local room and the [Chromium Spicetify fixture](../tests/publisher.ts). The released bundle published before and after the switch. The rebuilt bundle published on Start.

Native 480 × 120 screenshots showed the same track and fallback cover on all three visits. The solid scene color showed through the corners during playback and filled the entire frame after disconnection. No stream was started.

Spicetify 2.46.7 installed the local bundle into an isolated copy of Spotify Desktop 1.3.12.2781. The injected script matched the local build byte for byte and Spotify opened to the login screen. M10 stopped before sign-in and left the existing desktop profile untouched.

**23 December 2026 · M8 · Linux (x86-64)**

An isolated OBS Studio 33.0.3 profile with obs-browser 2.27.6 used a 480 × 120 Browser Source on a virtual X11 display. Browser hardware acceleration was disabled for software rendering. A simulated Spotify publisher sent playback to native Void in Miniflare. The room, key, port and OBS scene stayed the same across the switch from the compiled V1 site at `1e894fc` to the Start Worker.

- OBS showed the same track and pause position on both sites. The solid background showed through the corners and covered the entire frame after the five-second hide delay.
- The dashboard switched the live source between Classic, Sticker and Pixel. After closing the dashboard, **Never** kept the paused track visible past five seconds. Resuming, seeking and changing tracks updated the source. Disconnecting the publisher cleared it.

This run used local Workers and a simulated publisher. It did not repeat the desktop Spotify setup below or test Cloudflare staging.

**17 December 2026 · `f2d027e` · Omarchy Linux (x86-64)**

Spotify Desktop 1.3.12.2781 with Spicetify 2.46.7, Chromium 159.0.8154.58 and OBS Studio 33.0.3 with obs-browser 2.27.6 ran on a virtual X11 display. The test used a fresh Spicetify configuration, a separate Spotify profile with a signed-in session, an isolated OBS scene and the local V1 bundle. Automation routed the dashboard link into a separate Chromium profile. OBS rendered a 480 × 120 Browser Source. No public stream was started.

- **Setup and playback.** On first launch, Spicetify menus appeared after a Spotify UI reload. Later restarts loaded them automatically. Sharing started off and opening the sample created no room. Pairing and copying the URL worked. Native OBS frames showed transparent corners, live theme and vinyl changes, advancing elapsed time and decreasing remaining time.
- **Pause and seek.** Seeking to 48 seconds updated OBS. With a five-second delay, refreshing the source 2.5 seconds into a pause left the card visible at four seconds and blank by 6.1 seconds. With **Never**, the card remained visible after 70 seconds and an OBS restart.
- **Recovery.** Restarting the local Worker interrupted the connection. The publisher reauthenticated and sent one initial playback snapshot. Cancelling a second reconnect kept sharing off after a Spotify restart. A paired browser saved theme changes with Spotify closed. Restarting Spotify restored the overlay at the same URL.
- **URL lifecycle.** After a reset, the old source was transparent before and after refresh. The replacement showed live playback. A second room used a scripted legacy publisher and seeded local preferences. The desktop extension migrated once, retained the original URL and preserved the newer dashboard theme. The next handshake skipped migration.

This run covers local functional behavior. It does not measure long-session memory growth or drift, OS-level browser dispatch, other desktop platforms or production connectivity.
