# M0 compatibility baseline

**20 December 2026 · Boxscast V1.** The [migration](tanstack-start-migration.md#m0--record-the-compatibility-baseline) starts at `82962f9f0bcea13a92c8c17889d80fc6e95b357b`. Local `dev`, remote `dev` and `feat/tanstack-start-monorepo` all pointed to this commit when `feat/m0-compatibility-baseline` branched off. The two commits since the planning baseline (`03d3b9f`) changed documentation and agent guidance.

The existing editor session and OBS URL survived a local Worker restart. The published extension is reproducible from its tag. Use separate comparisons for the [published and development bundles](#extension-release).

## Reproduce the checks

Follow [Testing Boxscast](compatibility.md#reproduce-locally) from the repository root, then run the [local Worker](compatibility.md#local-worker) and the [browser continuity test](compatibility.md#browser-continuity-across-a-worker-change). Use the same Chromium build for pixel comparisons.

| Check                                         | Result on the V1 application                                                                                                                                                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vp install`, `vp check`                      | Install left the lockfile intact. 122 files formatted correctly, 89 checked for lint and types, no warnings or errors.                                                                                                                  |
| `vp test`                                     | 86 passed across 13 files, 0 failures in 6.32 s.                                                                                                                                                                                        |
| `vp run build`                                | First build after installation took 17.18 s wall time, including both Void preparation steps, TypeScript, extension, Worker and website.                                                                                                |
| `vpx tests/bundle.ts` and `vp run test:local` | Hosted and local extension simulations passed. The room suite passed against the local Worker, including legacy clients, offline edits, revocation, reconnects and limits.                                                              |
| `vpx tests/visual.tsx`                        | All 13 themes matched the [480 × 1560 reference](../tests/overlay-themes.png) byte for byte.                                                                                                                                            |
| `vpx tests/continuity.ts --restart`           | V1 → V1 control passed. The sample made no API or room requests. Pairing happened once, the grant fragment disappeared and Paper persisted. The original publisher, browser bookmark and viewer URL worked after restarting the server. |
| Local scheduled trigger                       | The development Worker accepted the cleanup event and returned HTTP 200 with `{"ok":true}`.                                                                                                                                             |

Dashboard captures at a 1220 × 840 viewport, light mode and reduced motion — [sample](images/m0-dashboard-sample.png) and [paired with Paper saved](images/m0-dashboard-paired.png). The overlay PNG was 298,977 bytes with SHA-256 `d3653e68f70870a570fb9b791586172a0a4895b96b1cfb21398584d41f2d9cfa`.

No baseline check failed. Void reported a schema without migrations. The existing `db/schema.ts` exports no tables. No schema changes or migrations were applied. The restart used a simulated publisher and Chromium. [Native desktop coverage](compatibility.md#desktop-coverage) is from 17 December. Repeat the [cross-version matrix](tanstack-start-migration.md#cross-version-matrix) as candidate builds become available.

After adding the M0 tests, `vp install --frozen-lockfile`, `vp check`, all 86 unit tests and both continuity modes passed. The rebuilt client (31 files), server (27 files) and extension release (3 files) matched the archived V1 build byte for byte. Both dashboard captures also matched on repeat runs.

### Build sizes

Bytes on disk and sums of individual files compressed with gzip level 6. Count files recursively, including nested assets. The full client row includes the JavaScript and CSS rows, fonts, manifest, icons and license notices. These totals measure build output, independent of browser caching.

| Output                                          | Files |     Bytes | Gzip bytes |
| ----------------------------------------------- | ----: | --------: | ---------: |
| `dist/client/**/*.js`                           |     6 |   711,528 |    238,996 |
| `dist/client/**/*.css`                          |     2 |    90,513 |     17,423 |
| All of `dist/client`                            |    31 | 1,128,945 |    530,876 |
| `dist/ssr/**/*.js`                              |    12 |   219,145 |     67,887 |
| `dist/extension/boxscast.js`                    |     1 |    36,506 |     11,016 |
| `dist/extension-local/boxscast.js` at port 5173 |     1 |    34,271 |     10,411 |

### Environment and lockfiles

- Omarchy Linux x86-64, Node 26.12.1, Bun 1.4.5, Chromium 159.0.8154.112. The deploy and release workflows use Bun 1.4.5 and Node `^24.22.0`.
- Vite+ 1.11.1, Vite core override 8.4.4001 (Vite 8.4.4), Vitest 5.1.2, TypeScript 7.1.2 and Void 1.15.1.
- React and React DOM 19.3.1, UI SDK core and React 0.1.0-beta.25, shadcn 4.24.1.

| File                                                           | SHA-256                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------ |
| `bun.lock` at `82962f9`                                        | `db0edcdca1c84503505abe717d2eaa4ea69b7061aac2b90878fbfb3dee8a09cf` |
| `bun.lock` after adding the test-only `playwright-core@1.66.1` | `8a2185e89d28b27c4cefdd0c89da4ef553b0e6f464acb971d4a7402c91d083c9` |
| `void.lock.json` unchanged                                     | `f8a9c89fd62310ef5fdf2adb847032579dfd8252987a9049627ca68624e8ff1d` |

## HTTP and WebSocket behavior

The local server returned the following responses for direct GET requests. The SPA shell sets the referrer policy to `no-referrer` in HTML.

| Path                                                | Status and response                                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`, `/dashboard`, `/dashboard/:id`, `/overlay/:id` | 200 `text/html`, `Cache-Control: no-store`. The client handles the pathname and fragment.                                                               |
| `/privacy`, `/licenses`, `/site.webmanifest`        | 200 `text/html`, `text/plain` and `application/manifest+json`, respectively.                                                                            |
| `/rooms/:id` without an upgrade                     | 426 `text/plain`.                                                                                                                                       |
| `/api/sessions` with GET and `/unknown`             | Both returned 200 HTML from the dev SPA fallback. Treat this as a local observation. Verify backend error routing and website 404s separately in M5–M6. |

The following contracts combine the [room checks](../tests/rooms.ts) with handler inspection. Some error paths, including unavailable recovery, were read from source.

- [Session creation](../apps/backend/routes/api/sessions.ts) accepts POST from the same origin, either Spotify origin (`xpui.app.spotify.com` or `open.spotify.com` over HTTPS) or requests without Origin. Success returns 201 JSON with a UUID `id` and two 72-character strings, `publisherToken` and `viewerToken`. The response sets `Cache-Control: no-store`, `Vary: Origin` and echoes a supplied allowed origin in `Access-Control-Allow-Origin`. A denied origin gets 403. Rate limiting returns 429.
- [Editor actions](../apps/backend/routes/api/editor/%5Bid%5D.ts) use same-origin POST to `/api/editor/:id` over HTTPS or local loopback HTTP. All responses use `no-store`. Pair, reset, logout and revokeAll return 200 with `{ "ok": true }`. Ticket and copy return 200 with `{ "ticket": … }` and `{ "url": … }`. Invalid input returns 400, an invalid grant 401, invalid origin or room ID 403, throttling or reset cooldown 429 and unavailable reset 503.
- Actions requiring a session return 401 when the cookie is missing or has the wrong length. With a 72-character cookie for an expired or revoked session, `ticket` returns 401 while `copy` returns 409. The dashboard treats 409 as an unavailable URL, which can also happen when viewer recovery fails.
- Pairing issues `bc_editor` scoped to `/api/editor/:id` with `HttpOnly`, `SameSite=Strict`, `Max-Age=2592000` and `Secure` on HTTPS. Logout clears it. Pairing grants last 60 seconds and editor tickets 30 seconds. Both are single use.
- [Room upgrades](../apps/backend/routes/rooms/%5Bid%5D.ws.ts) use `/rooms/:id`. Invalid origins or UUIDs get 403 and throttled upgrades 429. Authenticate within eight seconds using the first `auth` message. Spotify origins can publish only. A new publisher replaces the old one and resets sequence numbers. A returning migrated publisher sees `migration: false`.
- Legacy viewers receive `ready` then `playback` with appearance on the track. Protocol 2 viewers and editors receive `ready`, `config.snapshot`, then `playback` with appearance stored separately. Editors also receive `publisher.status` before playback and use a fresh ticket per connection. A missing track is `null`.
- [Client reconnects](../packages/shared/src/connection.ts) use exponential backoff up to 30 seconds plus jitter. Invalid or expired credentials (4401), forbidden actions (4403), publisher replacement (4409) and invalid payloads (1007) stop retries. The client retries editor authentication timeouts and temporary limits (4429). Resetting an OBS URL revokes the previous viewer with 4401.

## Deployment and rollback

`vpx void info --json` returned one inferred resource.

```json
{
	"resources": [
		{
			"file": "routes/rooms/[id].ws.ts",
			"definition": "defineRoom",
			"name": "rooms-id",
			"nameSource": "inferred",
			"className": "RoomsIdWs",
			"bindingName": "RoomsIdWs",
			"route": "/rooms/:id"
		}
	],
	"recordedResources": []
}
```

The empty `recordedResources` list coexists with an existing migration in [void.lock.json](../apps/backend/void.lock.json). The [source configuration](../apps/backend/void.config.ts), resolved lockfile, generated Worker configuration and room code agree on the following identities.

| Resource            | V1 value                                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website and backend | One Worker `boxscast-ext` at `https://boxscast-ext.isntboxs.workers.dev`. Workers.dev and preview URLs enabled, no custom routes, compatibility date `2026-03-24`.    |
| Storage             | SQLite class and binding `RoomsIdWs`, existing migration `void-ws-v1`. Room key `id=<uuid>`, [retention index](../apps/backend/server/retention.ts) `id=room-expiry`. |
| Rate limits         | `SESSION_LIMIT` namespace `582013`, 10 per 60 seconds. `SOCKET_LIMIT` namespace `582014`, 60 per 60 seconds.                                                          |
| Cleanup             | One [scheduled job](../apps/backend/crons/rooms.ts) at `*/15 * * * *`, 90 days of room inactivity.                                                                    |
| Recovery            | Preserve the backend secret `BOXSCAST_RECOVERY_KEY_V1` and the existing room data. Use a separate key for local tests.                                                |

Cloudflare deployment history showed 100% of traffic on the version deployed at `2026-12-19T15:19:18.452556Z`. That version contains the website and Worker together. The active and preceding version IDs were saved privately in `m0.local/rollback.txt`. An ignored local archive, `m0.local/82962f9.tar.gz`, retains the reference build's `.cloudflare/output/v1`, `dist/client`, `dist/ssr` and `dist/extension`. Its SHA-256 is `ba7a50543b7c3fd3aad720cec62994072b22ebc5b60ec3ddd7cca21d3b83387f`.

Before rollout, refresh the deployment references, verify the live namespace, bindings, migration history, secret availability and schedule, and preserve the active assets. Follow the [rollback plan](tanstack-start-migration.md#rollback) and repeat the continuity test with the original room. No deployment, production room test or rollback was performed in M0.

## Extension release

Both builds report version `1.0.0`. The shared appearance and configuration code changed after the release, including the addition of Sticker and Pixel themes. Compare migration builds with the development hash. Use the original tag and its lockfile to reproduce the distributed file.

| Source                                                       |  Bytes | SHA-256 of `boxscast.js`                                           |
| ------------------------------------------------------------ | -----: | ------------------------------------------------------------------ |
| `v1.0.0` at `42e0fd5`, identical to Marketplace at `0a18920` | 36,028 | `d56b50f0358c9d00d59cc0be91a52768eae51c365f6c7384d74dbc3e04bc8388` |
| Development at `82962f9`, hosted origin                      | 36,506 | `52df37fa814800a1b88218868f5b77738858c8155401eda3e83400a48a69e7ed` |

The [release rehearsal](boxscast-release.md) generated the hosted file, checksum and notes locally. Both bundle simulations and checksums passed. The published JS and its checksum file also matched the rebuild byte for byte. With the tag and Marketplace commit available locally, repeat from the repository root.

```sh
(
  set -eu
  unset BOXSCAST_ORIGIN
  vpx scripts/prepare-release.ts v1.0.0
  (cd dist/extension && sha256sum --check boxscast.js.sha256)

  release=$(mktemp -d)
  trap 'rm -rf "$release"' EXIT
  git archive v1.0.0 | tar -x -C "$release"
  (
    cd "$release"
    vp install --frozen-lockfile
    vpx scripts/prepare-release.ts v1.0.0
    cd dist/extension
    sha256sum --check boxscast.js.sha256
  )
  for file in boxscast.js boxscast.js.sha256; do
    git show "0a18920:$file" | cmp - "$release/dist/extension/$file"
  done
)
```

## Paths to review before moving files

| Area                  | Current assumptions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build and development | [Root scripts](../package.json) run `void prepare` around the production build and build the local extension before starting Vite. [Local server configuration](../scripts/local-origin.ts) reads the root `.env` and shares the port schema with `env.ts`. Root [Vite config](../vite.config.ts) points `@` to `src`, serves `brand/web` and builds the website and extension from the same directory.                                                                                                                                                                                                              |
| Types and transport   | [TypeScript](../tsconfig.json) extends `.void/tsconfig.json` and maps `@schema`, `void/db` and `void/routes`. The app includes generated bindings and `globals.d.ts` alongside browser, extension and backend code. Generated `.void/routes.d.ts` imports `../routes/rooms/[id].ws.ts` for `void/ws` and room actions. Regenerate these types after moving routes.                                                                                                                                                                                                                                                   |
| Imports               | Browser, extension, room handlers, server helpers and tests reach across folders with relative imports into `shared/`. Routes and the cron also import `server/`. Tests import application and extension files directly. `scripts/cost.ts` imports playback and protocol helpers.                                                                                                                                                                                                                                                                                                                                    |
| Public assets         | [BrandLogo](../src/components/BrandLogo.tsx) imports `brand/logos`. [Privacy](../apps/backend/routes/privacy.ts) reads `PRIVACY.md`. [Licenses](../apps/backend/routes/licenses.ts) imports root and dependency notices, including raw paths into `node_modules`, and links to `/third-party-licenses.txt`. [Visual tests](../tests/visual.tsx) read `dist/client/assets`, the source cover SVG and the PNG under `tests/`.                                                                                                                                                                                          |
| Extension             | The pack entry is `extension/index.ts`. It embeds `extension/modal.css`, `brand/logos/symbol-white.svg`, root and Void licenses, the selected origin and the update flag. The modal, update checker, [bundle test](../tests/bundle.ts) and [release script](../scripts/prepare-release.ts) use root package metadata. Preserve `CHANGELOG.md` and the hosted and local output paths.                                                                                                                                                                                                                                 |
| Delivery              | [Main deploy](https://github.com/mrboxs/boxscast-ext/blob/82962f9f0bcea13a92c8c17889d80fc6e95b357b/.github/workflows/void-deploy.yml) runs a frozen Bun install and `bunx void deploy --platform cloudflare` at the root. [Stable tags](../.github/workflows/release.yml) prepare and publish from `dist/extension`. [Marketplace sync](../.github/workflows/marketplace.yml) invokes [the distribution script](../scripts/sync-marketplace.sh) on release, dispatch or selected `main` changes. It checks the manifest, README, banner, license and verified release assets before pushing the distribution branch. |
