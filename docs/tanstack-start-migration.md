# Boxscast migration to TanStack Start

**25 December 2026 · [M12 complete](#m12--switch-production-to-start-and-monitor-the-rollout).** Production switched to TanStack Start on 24 December at 02:27:29 WIB on [`97fef64`](https://github.com/mrboxs/boxscast-ext/commit/97fef6427b3c04875fccb8a92340329e73c8a11f). The [first full day on Start](cloudflare-cost.md#m12-production-comparison) ended on 25 December at 02:27:30 WIB with no unresolved rollout regression. The native Worker still owns the public origin and room state.

The [M0 baseline](m0-compatibility-baseline.md), [M1 workspace setup](compatibility.md#workspace-commands), [M2 shared contracts](compatibility.md#shared-contracts), [M3 extension isolation](compatibility.md#spicetify-extension) and [M4 backend isolation](compatibility.md#native-void-backend) are complete. The M5 two-Worker proof, [M6 website routes](compatibility.md#tanstack-start-integration-check), [M7 dashboard](compatibility.md#dashboard-editing) and [M8 OBS viewer](compatibility.md#obs-viewer) passed locally. The [M9 workflows](deployment.md) are in place. M10 passed the [local upgrade and rollback matrix](compatibility.md#upgrade-and-rollback).

**Still pending.** [M13](#m13--retire-the-v1-spa-and-clean-up-the-workspace) has not started. Keep V1 and its assets available for [rollback](deployment.md#rollback-decisions).

Move every website route to TanStack Start in a Bun workspace managed with Vite+. Keep the [V1 room service](boxscast-v1.md), installed Spicetify extensions, paired browsers and OBS sources working throughout the migration. A user with a valid session and an existing OBS URL should be able to refresh both after deployment and keep streaming.

[Milestones](#migration-milestones) · [Release checks](#release-checks) · [Rollout](#rollout) · [Rollback](#rollback) · [Review sequence and estimates](#review-sequence-and-estimates) · [Definition of done](#definition-of-done)

## Scope and starting point

| Area        | Target                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Website     | TanStack Start, file-based TanStack Router routes, selective SSR, existing shadcn and UI SDK components |
| Backend     | Native Void on Cloudflare Workers, existing WebSocket rooms, Durable Objects and scheduled cleanup      |
| Extension   | Independently built Spicetify browser bundle with the current release process                           |
| Shared code | Explicit package exports for schemas, protocol, playback, appearance and client connections             |
| Tooling     | Bun workspaces, one lockfile and Vite+ for development, builds, checks and tests                        |
| Delivery    | Independent website and backend deployments, version-tagged extension releases                          |

Defer UI redesigns, new features, [Boxscast Studio](boxscast-studio.md), a WebSocket rewrite, database migrations, changes to authentication and broad dependency upgrades. Keep structural moves separate from behavior changes.

The planning baseline is `dev` at `03d3b9f`. The sibling `void-start` scaffold at `95acea1` supplies the website setup. The earlier [migration experiment at `bdb9c69`](https://github.com/mrboxs/boxscast-ext/commit/bdb9c6991bbcbdd831db03e4c73e78a3432d9439) also replaced Void room handling with a custom Durable Object and changed the client transport. Review its router, document shell, page routes, SSR fixes and regression tests individually. Keep the current room implementation, transport and resource history.

## Proposed architecture

[Void WebSocket routes](https://void.cloud/guide/websockets) require a native Void app on Cloudflare. [Void detects meta-frameworks](https://void.cloud/integrations/frameworks/overview) through package dependencies. Declare TanStack Start only in the website workspace and run each Void app from its own directory.

Keep the existing Worker as the public entry point. Forward website requests to a separate website Worker through a [Cloudflare service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/). The browser, OBS and Spotify continue to use one origin.

```text
Spotify Desktop, browser and OBS
             |
             v
https://boxscast-ext.isntboxs.workers.dev
             |
             v
boxscast-ext  (existing native Void Worker)
  |-- POST /api/sessions       -> create room
  |-- POST /api/editor/:id     -> editor actions
  |-- WS   /rooms/:id          -> RoomsIdWs
  |-- scheduled event          -> room and editor cleanup
  |
  '--- website requests        -> service binding -> TanStack Start Worker
                                                   pages, SSR and assets
```

The [extension stores credentials by origin](../apps/extension/src/session.ts). The [editor API](../apps/backend/routes/api/editor/%5Bid%5D.ts) checks the request origin, scopes its cookie to the room and builds OBS URLs from the origin. Keep these paths and the public hostname stable. Reserve API and room paths for the backend, including errors and ordinary HTTP requests to a WebSocket path. Keep each Worker's deployment checks local to that Worker.

**Alternative if M5 fails.** Evaluate [TanStack Start SPA mode](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode) with prerendered public pages and [static assets served by the native Void app](https://void.cloud/guide/app-types#adding-a-backend-to-a-static-site). This keeps one Worker and gives up request-time Start SSR and server functions. Document how the SPA shell, deep links, assets and plain-text licenses work before adopting this alternative.

## Target repository layout

This is the intended end state. Keep the current website available until its replacement and rollback path have passed testing.

```text
boxscast-ext/
├── apps/
│   ├── web/
│   │   ├── public/                    # Favicons, touch icon and web manifest
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   │   ├── __root.tsx
│   │   │   │   ├── index.tsx
│   │   │   │   ├── dashboard/
│   │   │   │   │   ├── index.tsx
│   │   │   │   │   └── $id.tsx
│   │   │   │   ├── overlay/$id.tsx
│   │   │   │   ├── privacy.tsx
│   │   │   │   └── licenses.ts
│   │   │   ├── features/{dashboard,appearance,overlay}/
│   │   │   ├── components/{ui,brand}/
│   │   │   ├── providers/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   ├── router.tsx
│   │   │   ├── routeTree.gen.ts
│   │   │   └── styles.css
│   │   ├── components.json
│   │   ├── tsr.config.json
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   ├── void.config.ts
│   │   └── void.lock.json
│   ├── backend/
│   │   ├── routes/
│   │   │   ├── api/sessions.ts
│   │   │   ├── api/editor/[id].ts
│   │   │   └── rooms/[id].ws.ts
│   │   ├── server/                    # Credentials, pairing, retention, config, viewer
│   │   ├── crons/
│   │   ├── db/
│   │   ├── env.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   ├── void.config.ts
│   │   └── void.lock.json             # Preserve the existing backend resource history
│   └── extension/
│       ├── src/                       # Entry, artwork, modal, session and updates
│       ├── globals.d.ts
│       ├── package.json
│       ├── tsconfig.json
│       └── vite.config.ts
├── packages/shared/
│   ├── src/                           # Appearance, config, connection, playback, protocol, local
│   ├── package.json
│   └── tsconfig.json
├── brand/
├── docs/
├── marketplace/
├── scripts/
├── tests/
├── .github/
├── AGENTS.md
├── CHANGELOG.md
├── LICENSE
├── PRIVACY.md
├── README.md
├── manifest.json
├── package.json
├── tsconfig.json
├── vite.config.ts
└── bun.lock
```

### Workspace ownership

| Package               | Responsibility                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `boxscast-ext`        | Shared tooling, repository tasks, release version, documentation and distribution metadata      |
| `@boxscast/web`       | TanStack Start and Router, React, Motion, Tailwind, shadcn, UI SDK, dashboard and OBS rendering |
| `@boxscast/backend`   | Native Void routes, server-only code, bindings, secrets, storage and cron                       |
| `@boxscast/extension` | Spicetify globals, publisher, settings dialog, updates and Vite+ Pack                           |
| `@boxscast/shared`    | Framework-independent contracts and helpers, with an explicit browser connection entry point    |

Use [Bun workspace dependencies](https://bun.sh/docs/pm/workspaces) with `workspace:*`. Each package declares its direct dependencies. Apps consume named shared exports and never reach into another app's source. Keep the shared package independent of application imports, server credentials and UI libraries. Avoid re-exporting browser code from modules consumed by the server.

### Dependency starting points

These versions are candidates for compatibility testing. Keep unrelated upgrades in separate changes.

| Dependency                     | Initial version             |
| ------------------------------ | --------------------------- |
| Vite+ / Vite core override     | `1.11.1` / `8.4.4001`       |
| Bun / TypeScript               | `1.4.5` / `~7.1.2`          |
| React / React DOM              | `^19.3.1`                   |
| TanStack Start / Router        | `1.170.1` / `1.171.0`       |
| Void backend / web             | `1.15.1` / `1.18.1`         |
| UI SDK core and React / shadcn | `0.1.0-beta.25` / `^4.24.1` |

Verify TypeScript 7 compatibility, the resolution of the two Void versions, generated WebSocket types and client bundling in a clean checkout. Keep the existing frontend dependencies needed by Boxscast, even when the scaffold does not use them.

## Migration milestones

### M0 — Record the compatibility baseline

- [x] Start implementation from an up-to-date `dev` on a new branch. Preserve local work and record the starting commit, runtime versions, lockfile and deployment configuration.
- [x] Inventory imports, generated types, asset paths and release scripts that assume the repository root. Record API responses, status codes, headers and WebSocket connection behavior.
- [x] Follow the [existing testing guide](compatibility.md). Record test counts, failures, build time, web and extension sizes, dashboard screenshots and the overlay baseline.
- [x] Rehearse the [extension release](boxscast-release.md) locally without publishing. Retain the previous known-good website and Worker versions for rollback.
- [x] Record `vpx void info --json` and compare the source and [backend lockfile](../apps/backend/void.lock.json) against the resource list below. Keep credentials, private URLs and secret values out of reports.

See the [baseline report](m0-compatibility-baseline.md) and [browser continuity test](compatibility.md#browser-continuity-across-a-worker-change). Recheck live resource identities before rollout.

Run the baseline checks during implementation. The local Worker needs its own recovery key as described in [Local Worker](compatibility.md#local-worker).

```sh
vp install
vp check
vp test
vp run build
vpx tests/bundle.ts
vpx tests/visual.tsx
```

Start `vp run dev`, then run `vp run test:local` in a second terminal.

| Contract                                       | Expected value                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| Public origin                                  | `https://boxscast-ext.isntboxs.workers.dev`                                |
| Worker / room resource                         | `boxscast-ext` / `rooms-id`                                                |
| Durable Object class and binding               | `RoomsIdWs`                                                                |
| SQLite migration tag                           | `void-ws-v1`                                                               |
| Room instance / retention index                | `id=<uuid>` / `id=room-expiry`                                             |
| Session / socket limits                        | `SESSION_LIMIT` 10 per minute / `SOCKET_LIMIT` 60 per minute               |
| Cleanup / inactive room retention              | Every 15 minutes / 90 days                                                 |
| Pairing grant / editor ticket / editor session | 60 seconds / 30 seconds / 30 days                                          |
| Recovery secret                                | Preserve the existing `BOXSCAST_RECOVERY_KEY_V1` value in the backend only |

**Exit when** the current release can be reproduced, any existing failures are recorded, and there is a repeatable before-and-after test for a room, a browser session and an OBS link created before the migration.

### M1 — Establish Bun workspaces and Vite+

- [x] Set up one workspace lockfile, pin the package manager used by CI and retain the Vite core override. Confirm a clean frozen installation.
- [x] Centralize linting, formatting, staged checks, tests and task definitions in the [Vite+ monorepo root](https://viteplus.dev/guide/monorepo). Keep app plugins and build targets local to each app.
- [x] Share base TypeScript settings. Isolate DOM, Worker and Spicetify globals. Keep each Void app's generated types separate and preserve the website's `@/` alias and editor SDK support.
- [x] Exclude generated files from formatting and linting. Ensure route and binding types are available before type checking a clean checkout.
- [x] Make CI target workspaces explicitly. Check that no noninteractive build opens a package picker or depends on a developer's current directory.

M1 keeps the full website and backend on the original Worker. The [workspace commands](compatibility.md#workspace-commands) provide a standalone SPA preview until the separate web Worker is proven in M5. The commands below describe the target architecture.

| Command                                                   | Expected result                                                            |
| --------------------------------------------------------- | -------------------------------------------------------------------------- |
| `vp install`                                              | Install all workspaces                                                     |
| `vp run dev`                                              | Build the local extension and start the integrated development environment |
| `vp run dev:web` / `vp run dev:backend`                   | Run an individual app                                                      |
| `vp run build`                                            | Build all apps with the required generation steps                          |
| `vp run build:web` / `vp run build:backend`               | Build an individual Worker                                                 |
| `vp run build:extension` / `vp run build:extension:local` | Produce hosted or loopback bundles                                         |
| `vp check` / `vp test`                                    | Validate the repository and run unit tests                                 |
| `vp run test:local`                                       | Run local integration tests                                                |
| `vp run test:visual` / `vp run test:bundle`               | Validate overlay rendering or the extension bundle                         |

**Exit when** a clean checkout resolves every workspace, root checks cover all packages, and the existing app still works.

### M2 — Extract shared contracts and client helpers

- [x] Move `appearance`, `config`, `connection`, `playback`, `protocol` and `local` into `packages/shared/src`. Expose each as an explicit subpath such as `@boxscast/shared/appearance`.
- [x] Keep the [wire schemas](../packages/shared/src/protocol.ts) and message formats intact. Cover legacy clients, protocol 2, authentication, playback sequence, configuration snapshots and revisions, conflicts, pairing, viewer rotation and reconnects.
- [x] Preserve the [typed WebSocket client](../packages/shared/src/connection.ts). Generate backend types first and [verify both consumers](compatibility.md#shared-contracts) against them without importing server runtime code or weakening checks with casts.
- [x] Inspect the web and extension outputs for server dependencies and secrets. Check that [importing playback helpers during SSR](../tests/shared-ssr.test.ts) never opens a socket or requires a browser.

The [restart test](compatibility.md#browser-continuity-across-a-worker-change) reopened an M1 editor session on M2 with the original bookmark, theme and OBS URL. Both local extension bundles published track changes through the M2 Worker to a Chromium overlay using a simulated Spicetify player.

**Exit when** shared tests pass, request and event formats match M0, and both the website and the existing publisher can talk to the same backend.

### M3 — Isolate the Spicetify extension

- [x] Move the extension and its globals into `apps/extension`. Keep the [Vite+ Pack behavior](../apps/extension/vite.config.ts), inline SVG and modal CSS, origin selection and hosted-only update checks.
- [x] Keep the root release version consistent across the [modal](../apps/extension/src/modal.ts), [update checker](../apps/extension/src/updates.ts), [release script](../scripts/prepare-release.ts) and [bundle tests](../tests/bundle.ts).
- [x] Preserve `dist/extension/boxscast.js`, `dist/extension/boxscast.js.sha256` and `dist/extension-local/boxscast.js` for current tooling. Keep local and hosted outputs separate.
- [x] Verify one browser IIFE with no split chunks, React website or Start runtime. Check the project and dependency license notices, production origin, absence of loopback URLs and secrets, checksum and simulated Spicetify lifecycle.

The local M2 and M3 bundles used the same paired session on the M2 Worker. With a simulated Spicetify player, the Chromium overlay kept the saved theme and original OBS URL across the upgrade and displayed new tracks from both builds.

**Exit when** the extension can build and run against the original backend independently of the new website, and release preparation succeeds without publishing.

### M4 — Isolate the native Void backend

- [x] Move API routes, the [room route](../apps/backend/routes/rooms/%5Bid%5D.ws.ts), server services, cron, database directory and environment schema together with the existing [Void configuration](../apps/backend/void.config.ts) and backend lockfile. Preserve the Cloudflare Worker identity explicitly.
- [x] Keep `defineRoom()`, `getRoom()` and the existing storage and authentication logic. Keep the old website usable with the relocated backend during the transition.
- [x] Compare `vpx void info --json` from `apps/backend` and generated bindings with M0. Confirm the class, namespace, migration history, instance keys, expiry index, rate limits and recovery key. Verify that only one [cleanup job](../apps/backend/crons/rooms.ts) runs.
- [x] Extend the [room integration suite](../tests/rooms.ts) with malformed messages, invalid credentials and origins, ordinary HTTP requests to a socket path, restart recovery and a previously persisted room and session. Exercise limits only on loopback.

| Method and endpoint    | Behavior to preserve                                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/sessions`   | Create a room, validate origin, apply rate limits and return publisher and viewer credentials                                            |
| `POST /api/editor/:id` | `pair`, `ticket`, `copy`, `reset`, `logout` and `revokeAll` with the same validation, cookies, response bodies, headers and status codes |
| `WS /rooms/:id`        | Authenticate publisher, viewer and editor connections and preserve playback, updates, close codes and reconnect behavior                 |

The [local upgrade checks](compatibility.md#native-void-backend) reopened a room and editor session created on M3. The M4 build matched the M0 Worker configuration and retained the same SQLite class, migration, rate limits, secret binding and single scheduled job. Production verification remains part of rollout.

**Exit when** the old website and extension work with the relocated backend, stored configuration is accessible, and there is no unexpected database migration or new production room namespace.

### M5 — Prove the Start integration before migrating pages

- [x] Adapt the sibling scaffold's router, root document, TypeScript, route generator and shadcn configuration. Reuse Boxscast's UI SDK Nova components and styles. Give the web Worker its own configuration and identity. Leave scaffold lockfiles, generated types, credentials and deployment metadata behind.
- [x] Follow the [Void integration guide](https://void.cloud/integrations/frameworks/tanstack-start). Order the website plugins as development-only TanStack Devtools, Tailwind, `voidPlugin()`, `tanstackStart()`, React and the React Compiler Babel preset. Keep Void immediately before Start.
- [x] Create a minimal SSR page in an isolated environment. Exercise the service binding from the native Worker. Preserve the public URL, request method, response status, content type, headers and streaming behavior.
- [x] Check HTML, JS chunks, CSS, fonts, icons, deep links, assets after a second deployment and missing assets. Verify API errors and WebSocket upgrades reach the native backend even when website routing fails. Test that an unavailable website Worker leaves existing room traffic operational.
- [x] Test [Void auxiliary Workers](https://void.cloud/reference/api/plugin) for local development. Preserve one configurable loopback origin, defaulting to `http://127.0.0.1:5173`, across the local extension, website, editor cookies, API and sockets. Verify hot reload and isolate local data from production bindings.
- [x] Rehearse an independent web release and rollback in isolated local runtimes with active room sockets.
- [x] Confirm an independent Cloudflare staging deployment, an end-to-end check through the binding and a rollback while the public backend continues serving V1.

**Local result.** M5 tested the private `boxscast-web` Worker at `/start/` through an optional service binding. M6 replaces that page with real routes and keeps the streaming check at `POST /start/check`. V1 remains the default. Use the [rollout rehearsal](compatibility.md#independent-web-rollout-rehearsal) to retain old chunk URLs during both upgrade and rollback.

**Decision for M6.** Continue with two Workers in local development and isolated previews. The independent deployment and rollback rehearsal passed in Miniflare. Verify the same sequence on Cloudflare staging before routing public traffic to Start. If a blocker remains, keep V1 active and test the [single-Worker alternative](#proposed-architecture).

### M6 — Move website routing and public pages

The [Start file routes](../apps/web/src/routes/) use [selective SSR](https://tanstack.com/start/latest/docs/framework/react/guide/selective-ssr) for browser-dependent features. The [V1 entry](../src/main.tsx) retains its own dispatch for the unbound Worker. The two sites share the [landing page](../src/Landing.tsx), [dashboard](../apps/web/src/features/dashboard/dashboard-page.tsx) and [viewer](../apps/web/src/features/overlay/overlay-page.tsx) during the migration.

| Public path      | Target under `apps/web/src/routes/` | Rendering and expected behavior                                             |
| ---------------- | ----------------------------------- | --------------------------------------------------------------------------- |
| `/`              | `index.tsx`                         | SSR landing page with typed navigation and no room connection               |
| `/dashboard`     | `dashboard/index.tsx`               | Client-side sample with no room creation                                    |
| `/dashboard/$id` | `dashboard/$id.tsx`                 | Client-side editor and pairing                                              |
| `/overlay/$id`   | `overlay/$id.tsx`                   | Client-side viewer with a transparent initial document                      |
| `/privacy`       | `privacy.tsx`                       | SSR from [PRIVACY.md](../PRIVACY.md)                                        |
| `/licenses`      | `licenses.ts`                       | Server route returning plain text and a working link to the bundled notices |

- [x] Move head metadata, `HeadContent`, `Scripts`, stylesheet, icons, manifest and `no-referrer` policy to the root document. Preserve the existing landing page copy, branding and links.
- [x] Make the [theme provider](../src/components/theme-provider.tsx) safe during SSR and hydration. Check storage access, theme changes, browser globals and artwork fallback URLs. Keep development tools and shared loading or error UI out of OBS.
- [x] Resolve license files through the appropriate workspace dependencies. Verify `/third-party-licenses.txt` against a production build.
- [x] Test direct loads, reloads, history navigation, links, missing routes and missing assets. Check the response status and body as well as the page shown in a browser.

**Local result.** The [route checks](../tests/start.ts) passed in development and the compiled preview. The [continuity check](../tests/continuity.ts) also passed with the existing editor and viewer. The V1 paths remain available through `vp run dev`.

### M7 — Migrate the dashboard

The [dashboard page](../apps/web/src/features/dashboard/dashboard-page.tsx) and [appearance controls](../apps/web/src/features/appearance/) now live in the web workspace. Both Start and V1 render the same editor. The [session hook](../apps/web/src/features/dashboard/hooks/use-dashboard-session.ts) starts pairing when the room route mounts. A failed [editor import](../apps/web/src/features/dashboard/lazy-dashboard.tsx) leaves that exchange running. The [connection hook](../apps/web/src/features/dashboard/hooks/use-dashboard-connection.ts) owns the socket, sync state and cleanup.

#### Sample and pairing

- [x] Open `/dashboard` with sample playback and editable appearance. No room, pairing request or server save should occur.
- [x] Preserve `/dashboard/{roomId}#{grant}`. Read the fragment in the browser, remove it from history while preserving router state, then submit the grant exactly once. Obtain the editor cookie, request a fresh single-use ticket, connect the editor WebSocket and apply the initial snapshot.
- [x] Test preloading, StrictMode, retries, reloads, back/forward navigation and switching rooms. Neither a preload nor a repeated render may consume a grant. Keep credentials out of SSR output, loader caches, logs, analytics and development panels.
- [x] Preserve the room-scoped HttpOnly cookie, SameSite policy and expiry. Confirm an existing bookmark works without a new grant. Exercise expired grants, invalid sessions and temporary failures separately.

#### Editing and session actions

- [x] Preserve [autosave](../apps/web/src/features/dashboard/dashboard-sync.ts) with a 150 ms debounce, one pending write, a 15-second timeout and a matching request ID for acknowledgements. Retain base revisions and both manual conflict choices.
- [x] Test edits from two tabs and a network interruption during a save. Read a fresh snapshot before retrying. Verify edits while Spotify is closed and the editor remains connected to the backend.
- [x] Test Copy OBS URL, clipboard fallback, confirmed reset, cooldown, session expiry, logout, sign out all browsers and editor reconnect. Verify a revoked session cannot continue editing.
- [x] Verify loading, error and saved states and clean up old sockets, timers and pending work when switching rooms or leaving the page.

**Local result.** The [continuity check](../tests/continuity.ts) reopened a V1 bookmark on Start with the original cookie, saved theme and OBS URL. The [dashboard checks](../tests/dashboard.ts) exercised interrupted saves, both conflict choices, URL rotation and session revocation. An unchanged pre-migration extension bundle paired and published playback through native Void with a simulated Spicetify player. Native desktop verification remains part of the release checks.

#### Follow-ups from [PR #28](https://github.com/mrboxs/boxscast-ext/pull/28)

- [x] In the [sample playback check](../tests/start.ts), verify that selecting Sticker switches the preview to Berry Pop while paused and that Berry Pop resumes playing.
- [x] In the [dashboard check](../tests/dashboard.ts), count OBS URL reset requests. Cancel should send none. Each of the two confirmed attempts should send one, including the attempt during cooldown.
- [x] During M8, move the `sample` override from [NowPlaying](../apps/web/src/features/overlay/components/now-playing.tsx) into the [visual test fixture](../tests/visual.tsx). Set the fixture track’s playback state, pin its position for repeatable comparisons and remove the unused prop.

### M8 — Migrate the OBS viewer

The [Start route](../apps/web/src/routes/overlay/%24id.tsx) and [V1 entry](../src/LegacyViewer.tsx) pass the room and browser fragment to the same [overlay page](../apps/web/src/features/overlay/overlay-page.tsx). A change to either creates a fresh viewer. The [playback state](../apps/web/src/features/overlay/lib/overlay-state.ts) still owns visibility and expiry. OBS and the dashboard preview share [NowPlaying](../apps/web/src/features/overlay/components/now-playing.tsx), the three [theme families](../apps/web/src/features/overlay/themes/) and the [public cover fallback](../brand/web/record-cover.svg) at `/record-cover.svg`.

- [x] Preserve `/overlay/{roomId}#{viewerToken}`. Read the viewer token in the browser and leave it in the fragment for refresh. Keep it out of query strings, server data and logs.
- [x] Keep one active viewer socket per mounted source. Dispose of the previous connection and timers when the room or token changes. Clear playback on disconnect.
- [x] Keep the 480 × 120 surface transparent from the first frame, including invalid or revoked links. Retain [Boxscast's transparent body](../src/index.css). The scaffold's opaque body background would cover the OBS scene.
- [x] Exclude dashboard backgrounds, development panels, spinners and visible error screens from the source. Verify transparency during startup, reconnect, idle, hide and exit transitions.
- [x] Check cover loading and fallback, animated vinyl, elapsed and remaining time, progress, track changes, seeks, pause and resume, reduced motion and accent modes. Preserve the pause age through a seek, appearance change and OBS refresh. Test 5, 10 and 30 seconds and **Never**.
- [x] Update [visual test](../tests/visual.tsx) imports and built asset paths. Compare all 13 designs with the [existing visual baseline](../tests/overlay-themes.png) and verify live rendering in native OBS.

| Family  | Designs                                     |
| ------- | ------------------------------------------- |
| Classic | Album, Midnight, Paper, Clear, Liquid Glass |
| Sticker | Berry Pop, Space Cat, Mixtape, Matcha       |
| Pixel   | Pocket, Night Rail, Dungeon, Sunny Farm     |

**Local result.** All 13 themes matched the original PNG byte for byte using both builds. [Native OBS](compatibility.md#desktop-coverage) reopened the same Browser Source after switching from V1 to Start and kept playing after the dashboard closed. The [viewer check](../tests/overlay.ts) also verified transparent output after URL revocation and refresh.

#### Follow-up from [PR #29](https://github.com/mrboxs/boxscast-ext/pull/29)

- [x] In the [visual test](../tests/visual.tsx), make `--update` replace the [baseline PNG](../tests/overlay-themes.png) only after Start and V1 both render successfully and their screenshots match byte for byte. Keep the existing baseline intact if either render fails or the images differ.

### M9 — Separate CI and deployment

- [x] Replace automatic deployment on pushes to `main` with [scoped validation](../.github/workflows/check.yml) and separate manual [website](../.github/workflows/deploy-web.yml) and [backend](../.github/workflows/deploy-backend.yml) deployments.
- [x] Preserve the [tagged extension release](../.github/workflows/release.yml) and [Marketplace synchronization](../.github/workflows/marketplace.yml). Website changes must never publish an extension.
- [x] Use the pinned runtime, frozen lockfile and explicit working directories. Run each app's prepare and build steps with its own configuration. Disable caching for deployments and keep local extension artifacts out of releases.
- [x] Keep the recovery key on the backend. Check [generated configuration and migrations](../scripts/ci/worker.ts) and [live deployment metadata](../scripts/ci/live.ts) before deployment.
- [x] Verify the website workflow on [Cloudflare staging](deployment.md#github-actions-staging-verification) with promotion disabled.
- [x] Verify both [production deployment workflows](deployment.md#m12-production-cutover) during M12.
- [x] Test the website through a service binding in isolation locally. [Void can activate a Worker without a public URL without an automatic readiness check](https://void.cloud/integrations/cloudflare). Verify the candidate before the public entry point uses it.

| Change                   | Validation                         | Delivery                                |
| ------------------------ | ---------------------------------- | --------------------------------------- |
| Website                  | Website, routing and visual checks | Website Worker                          |
| Backend                  | Backend and room integration tests | Native Void Worker                      |
| Extension                | Hosted and local bundle checks     | Version tag only                        |
| Shared package           | All consumer tests                 | Affected apps, preserving release rules |
| Root tooling or lockfile | Full validation                    | Review affected apps                    |
| Documentation            | Document and link checks           | No app deployment                       |

**Local result.** A frozen install in a clean copy built the hosted and local bundles. The release rehearsal verified the checksum and rejected a loopback origin. The compiled V1 and Start Workers passed the room and browser suites, and both renders matched the 13-theme baseline. A second web build served its revision manifest and a retained chunk through the isolated binding. Cloudflare metadata checks used simulated responses. The pull request checks passed for M9 and its follow-up. [M11](deployment.md#staging-rehearsal) subsequently verified deployment and rollback on Cloudflare staging.

**Exit when** a web-only release and rollback work without an extension release, and the backend can deploy without replacing the room namespace or changing the public origin.

#### Follow-up from [PR #30](https://github.com/mrboxs/boxscast-ext/pull/30)

- [x] Update [CI change selection](../scripts/ci/scope.ts) so edits to [rooms.ts](../tests/rooms.ts) select backend checks and edits to [continuity.ts](../tests/continuity.ts) select website checks. Skip extension bundle tests when only these files change.

### M10 — Verify local regression coverage and rollback

- [x] Run a frozen install in a clean directory and verify generated types, formatting, lint, all 15 test files, both extension bundles, the release checksum, both Workers, browser checks and all 13 themes.
- [x] Validate the generated backend configuration with and without `WEBSITE`, run the bound local smoke test and check staging and production website builds. These checks use local output and disposable bindings.
- [x] Rehearse the [six combinations](#cross-version-matrix) locally. Restore the V1 site on the relocated backend, then restore the original Worker and its assets. Preserve the [M0 archive and checksums](m0-compatibility-baseline.md).
- [x] Reopen the original 480 × 120 Browser Source in native OBS before the upgrade, on Start and after website rollback. See [desktop coverage](compatibility.md#desktop-coverage).
- [x] Update the [README](../README.md#development), [architecture](boxscast-v1.md), [testing](compatibility.md), [deployment and rollback](deployment.md) and [workspace guidance](../AGENTS.md). Document generated types and environment ownership.

**Exit when** a clean checkout reproduces the local checks and the same test room survives both upgrade and rollback. M10 used a simulated player for native OBS playback. The isolated Spotify installation reached the login screen.

### M11 — Verify desktop playback and Cloudflare staging

Keep public routing on `v1` throughout M11. Use dedicated test rooms and record app versions, build revisions and results. Keep credentials and private links out of reports.

#### Signed-in desktop acceptance

- [x] Run the [desktop checks](compatibility.md#desktop-checks) with a signed-in Spotify Desktop profile, Spicetify and a private 480 × 120 OBS Browser Source. Open the sample dashboard before connecting and confirm it creates no room.
- [x] Pair from the native extension menu, save a theme and copy the OBS URL. Check play, pause, resume, seek, track changes, visibility delays and transparency. Refresh the source after a seek and verify progress resumes correctly.
- [x] Close Spotify, save another edit and restart Spotify. Verify the original bookmark, saved appearance and OBS source. Interrupt the connection, turn sharing off during retry and confirm it stays off after restart. Test URL reset and revocation in a separate disposable room.

#### Staging and rollback rehearsal

- [x] Prepare the [protected environments and private Workers](deployment.md#one-time-setup-before-deployment). Verify the staging and preview backends have separate test keys, storage and room namespaces. Confirm each `WEBSITE` binding reaches its intended web revision.
- [x] Integrate the migration through [`dev` in PR #34](https://github.com/mrboxs/boxscast-ext/pull/34) and [`main` in PR #35](https://github.com/mrboxs/boxscast-ext/pull/35) with the V1 fallback intact. Pass the [full Check workflow](https://github.com/mrboxs/boxscast-ext/actions/runs/51400851837) and run [Deploy website](https://github.com/mrboxs/boxscast-ext/actions/runs/51401258609/attempts/2) from `main` with `promote=false`.
- [x] Create a room on V1 at the staging origin. Keep that origin, room, browser profile and OBS scene across the switch to Start. Check assets, dashboard saves, playback and reconnects through the backend. Deploy and roll back the website independently of the backend and extension.
- [x] Rehearse [both recovery paths](deployment.md#before-cutover) on staging. Remove the binding to serve V1 on the relocated backend, then restore the previous compatible Worker and its assets. After each change, verify the original cookie, exact OBS URL, playback and a new save.

**M11 passed on 24 December 2026.** [Signed-in Spotify and Spicetify](compatibility.md#desktop-coverage) drove native OBS on loopback. The separate [seven-step Cloudflare rehearsal](deployment.md#staging-rehearsal) used a simulated publisher and preserved the editor cookie, saved appearance and OBS URL through the website upgrade and both recovery paths. The [GitHub Actions run](deployment.md#github-actions-staging-verification) then verified `21a7a2c` through the staging binding. Backend deployment access moved to the protected environment. Public routing stayed on V1.

#### M11 follow-up before production

- [x] Separate backend and private website metrics in [BoxscastUsage](../scripts/usage.graphql). Test the [offline comparison](cloudflare-cost.md#rollout-monitoring) with synthetic responses, including missing samples and partial results.
- [x] Reproduce the [stale staging revision](deployment.md#github-actions-staging-verification) in [automated tests](../tests/rollout.test.ts). Bound the wait for propagation, reject persistent mismatches and document [verification without another upload](deployment.md#recheck-a-deployment-without-publishing-again).
- [x] Document [rollback criteria](deployment.md#rollback-decisions) and [recovery without GitHub Actions](deployment.md#emergency-recovery-without-github-actions) for each production Worker.
- [x] Merge [PR #36](https://github.com/mrboxs/boxscast-ext/pull/36) to `main`, fast-forward `dev` and verify Check on [main](https://github.com/mrboxs/boxscast-ext/actions/runs/51414290485) and [dev](https://github.com/mrboxs/boxscast-ext/actions/runs/51414505348) at `97fef64`. Public routing stayed on V1 throughout M11.

Production snapshots, the live comparison and any change to public routing belong to M12.

### M12 — Switch production to Start and monitor the rollout

- [x] Record both active versions, their assets and the V1 routing choice privately. Verify the live `RoomsIdWs` namespace, SQLite export, migration history, recovery key binding, rate limits and 15-minute schedule against [M0](m0-compatibility-baseline.md).
- [x] Pair a private production room on V1 from signed-in Spotify using the released extension. Save Paper and retain the dashboard bookmark and the original OBS scene.
- [x] [Promote the verified website](deployment.md#m12-production-cutover). Check HTML, scripts, styles, streaming and revision through preview while the public origin still serves V1.
- [x] Follow the [backend routing procedure](deployment.md#backend-release-and-routing). Select `start` in the protected backend environment and at dispatch. Verify the public revision before updating the website environment to match.
- [x] [Reopen the original bookmark and refresh the existing Browser Source](compatibility.md#m12-production-continuity). Verify playback, editing, reconnects and assets in already-open tabs without reinstalling the extension, pairing again or changing the OBS URL.
- [x] Keep V1 available for **at least 24 hours after cutover**. Compare [rollout metrics](cloudflare-cost.md#m12-production-comparison) with V1, including HTTP 4xx and 5xx responses, pairing and session failures, WebSocket reconnects, missing assets, Durable Object errors, Worker CPU, requests, scheduled cleanup and cost.

**Result.** [Both Worker versions](deployment.md#m12-production-cutover) stayed at 100% throughout the window. All 48 assets matched and all 96 cleanup slots succeeded. Neither Worker reported invocation errors or HTTP 5xx. Room disconnects increased, with the same five-minute peak per room as V1. The original editor and OBS source reconnected successfully.

**Exit when** the public checks pass, the observation period is complete and no rollout regression remains unresolved. If continuity breaks, follow the [rollback procedure](#rollback), verify the original room and repeat the observation period after the next cutover.

### M13 — Retire the V1 SPA and clean up the workspace

Start only after M12 passes. Keep the public native Worker, room protocol, installed extension compatibility and stored data intact.

- [ ] Prove on an isolated origin that the archived V1 Worker and matching assets can restore a known room without rebuilding the SPA from the current checkout. Document how to restore that version once the `v1` routing option is gone.
- [ ] Move shared UI, styles, brand components and license helpers still used by Start out of root `src/`. Update imports, aliases and workspace ownership before deleting legacy files.
- [ ] Update the [visual suite](../tests/visual.tsx) to compare Start with the pinned 13-theme baseline. Keep [upgrade and rollback coverage](../tests/upgrade.ts) using archived or pinned V1 builds. Verify the replacement tests before removing the old build tasks.
- [ ] Remove the [SPA entry](../apps/backend/index.html), [manual router](../src/main.tsx), [standalone V1 build](../apps/web/vite.v1.ts), [V1 build configuration](../scripts/v1-website.ts) and obsolete fallback routes. Account for old `/assets/` requests from open tabs before retiring those files.
- [ ] Make Start the default for integrated development, preview and deployment. Update CI, smoke checks and routing options together. Keep `/api` and `/rooms` on native Void, including errors and WebSocket upgrades.
- [ ] Remove duplicate styles and confirmed unused dependencies. Refresh the README, architecture, testing, deployment, rollback and workspace guidance. Repeat the [release checks](#release-checks) from a clean frozen install and verify the final layout on staging.

**Exit when** Start serves every website route, no current build or deployment depends on the old SPA source, and the released extension, existing sessions and OBS URLs still work. Recovery from a known-good version must remain reproducible.

## Release checks

### Test coverage

| Area                     | Required evidence                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Installation and tooling | Frozen install from a clean checkout, generated types, TypeScript, formatting and lint results across all packages   |
| Unit tests               | Preserve coverage from the 13 baseline test files and add migration regressions                                      |
| API and WebSocket        | Publisher, editor and viewer behavior, cross-room isolation, invalid input, reconnects, legacy events and protocol 2 |
| Browser                  | Direct loads, client navigation, hydration, pairing once, no leaked tokens, existing bookmarks and two-tab conflicts |
| Extension                | Hosted and local bundle simulations, licenses, version, checksum and an installed V1 publisher                       |
| Rendering                | Existing theme baseline plus [native Spotify, Spicetify and OBS checks](compatibility.md#desktop-checks)             |
| Infrastructure           | Namespace, persisted rooms, expiry index, recovery, rate limits, 15-minute schedule and routed assets                |
| Recovery                 | Rollback to the previous site and compatible Worker with original links, cookies and configuration intact            |

### Cross-version matrix

Use a dedicated test room created on the baseline build. Keep its original browser session, configuration and private OBS source across the upgrade and rollback. Use a separate disposable room for destructive reset and revocation tests.

| Publisher        | Website                         | Backend                                  | Required result                                |
| ---------------- | ------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| Existing V1      | Existing                        | Existing                                 | Reproduce baseline                             |
| Existing V1      | Start                           | Original V1 service through test routing | Pair and stream successfully                   |
| Existing V1      | Start                           | Relocated backend                        | Reuse saved settings, cookie and OBS URL       |
| Rebuilt V1       | Start                           | Relocated backend                        | Pass the complete workflow                     |
| Legacy publisher | Start                           | Relocated backend                        | Migrate once and preserve newer saved settings |
| Existing V1      | Previous website after rollback | Relocated backend                        | Continue streaming and editing                 |

## Rollout

| Milestone                                                       | Public website                                          | Evidence needed to proceed                                                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [M10](#m10--verify-local-regression-coverage-and-rollback)      | V1                                                      | Clean local checks and a successful upgrade and rollback                                                     |
| [M11](#m11--verify-desktop-playback-and-cloudflare-staging)     | V1                                                      | Signed-in playback, independent web deployment and staging recovery                                          |
| [M12](#m12--switch-production-to-start-and-monitor-the-rollout) | V1 until approved cutover, then Start with V1 available | Original production test room still works and at least 24 hours of monitoring show no unresolved regressions |
| [M13](#m13--retire-the-v1-spa-and-clean-up-the-workspace)       | Start                                                   | Clean builds and release checks pass without SPA source, and archived recovery works                         |

## Rollback

Through M12, the backend can serve V1 by restoring the `v1` routing choice. After M13 removes that option, restoring V1 requires the archived compatible Worker and its matching assets. A Start-only regression can still be handled by restoring the previous Start release.

| Symptom                                                | Action                                                                            |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Hydration error, broken asset or opaque OBS background | Restore the previous website version and its assets                               |
| Pairing or bookmark failure                            | Return website traffic to the previous dashboard and retest the original cookie   |
| Website Worker unavailable                             | Restore prior frontend routing while leaving native room and API handling active  |
| Backend routing regression                             | Restore the previous compatible Worker version and verify a known room            |
| Unexpected binding, namespace or migration change      | Stop deployment before switching traffic and reconcile the resource configuration |
| Extension regression                                   | Keep the distributed V1 release in place and withhold the new bundle              |

Preserve the original recovery key, room storage, session records, configuration revisions and migration history during every rollback. Never reset storage, recreate rooms or rotate users' OBS links as a recovery step. Verify access, playback, editing and the cleanup schedule again after restoring traffic.

## Review sequence and estimates

The original estimates cover M0 through M10 on the migration branch. Review M11 through M13 separately using the [rollout evidence](#rollout). Record deployment revisions and recovery results alongside the relevant code reviews.

| PR  | Milestone and scope                                      | Risk   | Engineer-days |
| --- | -------------------------------------------------------- | ------ | ------------- |
| 01  | M0 — Baseline and regression coverage                    | Low    | 0.5           |
| 02  | M1 — Bun workspaces and Vite+                            | Medium | 1             |
| 03  | M2 — Shared package                                      | Medium | 0.5–1         |
| 04  | M3 — Extension isolation                                 | Medium | 0.5–1         |
| 05  | M4 — Native Void backend isolation                       | High   | 1             |
| 06  | M5 — Start scaffold and service binding proof of concept | High   | 1–2           |
| 07  | M6 — Root document and public routes                     | Low    | 0.5           |
| 08  | M7 — Dashboard migration                                 | High   | 1–2           |
| 09  | M8 — OBS viewer migration                                | High   | 1             |
| 10  | M9 — CI and deployment                                   | High   | 1             |
| 11  | M10 — Local regression, rollback and documentation       | Medium | 1–2           |
|     | **Original M0–M10 estimate for one engineer**            |        | **9–13**      |

Reserve at least 24 hours of elapsed time for M12 monitoring. Review M13 as a separate cleanup change after the production results are available.

## Definition of done

- [x] One Bun workspace and lockfile support independent builds and repository-wide Vite+ checks.
- [ ] TanStack Start owns every website route. The manual SPA router has been retired.
- [x] Dashboard editing, conflicts, reconnects, all 13 themes and transparent OBS playback pass on the migrated site.
- [x] Signed-in Spotify and Spicetify playback passes with native OBS. Staging demonstrates independent website deployment and both recovery paths.
- [x] Existing users keep their valid sessions, OBS URLs, saved appearance and installed extension without pairing or installing again, verified in the [original production test room](compatibility.md#m12-production-continuity).
- [x] The public origin, Durable Object namespace, migration history, recovery key, rate limits and scheduled cleanup remain intact.
- [x] At least [24 hours of production monitoring](cloudflare-cost.md#m12-production-comparison) are complete and all rollout regressions are resolved.
- [ ] Website and backend deployments, the extension release and Marketplace synchronization follow their intended triggers.
- [ ] A clean checkout builds and passes the release checks without SPA source. The documented rollback procedure restores access to an existing room using the archived Worker and assets while preserving stored data.
