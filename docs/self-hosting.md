# Self-host Boxscast

Use this guide to run the OBS overlay and room service on your own Cloudflare account. The Spicetify extension connects to the server selected at build time. Each origin has its own broadcast preference, room credentials and appearance settings.

## Viewer recovery key

Set `BOXSCAST_RECOVERY_KEY_V1` to 32 random bytes encoded as 64 hexadecimal characters. Generate independent values for local and production use, for example with `openssl rand -hex 32`. For local tests put `BOXSCAST_RECOVERY_KEY_V1=<local value>` in the ignored root `.env` before starting Void. For production provision the value as a Worker secret before enabling dashboard access. Keep it out of Git, client variables and build artifacts.

The room encrypts the viewer credential with AES-GCM and authenticates the room ID and URL generation. Keep the original key available until all records have been re-encrypted under a newer version. Losing the key prevents copying stored links. It does not invalidate working OBS sources. The room can import a matching credential during migration or pairing from the original extension. If the key is missing, restore it before attempting a reset. If the original key is lost permanently, configure a replacement and confirm a reset in the paired dashboard to issue a new URL. Replace every OBS source using the old URL. A confirmed dashboard reset requires a configured key and disconnects existing viewers.

## Test on loopback

Set the [local recovery key](#viewer-recovery-key) in the root `.env`. Optionally set `VITE_BOXSCAST_LOCAL_PORT=5173` to choose a port. The extension, web dashboard and OBS share one HTTP origin on 127.0.0.1. The WebSocket client derives its address from that origin. Restart the dev command and reinstall the local bundle after changing the port.

```sh
vp install
vp run dev
```

This builds `dist/extension-local/boxscast.js` and starts Void at `http://127.0.0.1:5173` by default. Keep the server running. In a second terminal run `vp run test:local` to verify the extension's socket address and simulate playback, pause, disconnect, offline edits and URL resets against local rooms.

1. Back up your installed `boxscast.js`. Follow the [installation guide](../README.md#install-from-source) from step 2 using the **extension-local** file. Apply Spicetify on the same computer as Void.
2. In Spotify choose **Profile → Boxscast → Connect**, then **Open Dashboard**. Play a song, pause and switch tracks. Compare Spotify with the dashboard’s live preview and a temporary OBS source using the dashboard's **Copy OBS URL** action.
3. Restore your original extension and reapply Spicetify after testing. The hosted and local rooms use separate credentials and broadcast preferences.

To rebuild only the local extension run `vp run build:extension:local`. The normal `vp run build:extension` still targets the hosted service unless you set `BOXSCAST_ORIGIN` explicitly.

## First deployment to a new Cloudflare account

Start with a fresh checkout dedicated to the new deployment. The upstream `void.lock.json` pins the original account and Worker. **Only for a new, independent deployment**, move that file outside the checkout before running setup. For an existing deployment, keep its own lock file and migration history intact.

1. In `void.config.ts`, set a unique `name` inside the existing `cloudflare` object. Keep both rate limit bindings and their names. If you already use their namespace IDs in the same account, select unused numeric IDs to avoid sharing counters.
2. Update [PRIVACY.md](../PRIVACY.md) with your service origin, operator, retention practices and contact details. The Worker renders headings, paragraphs and plain HTTPS links from this file at `/privacy`.
3. Connect using [Void's Cloudflare integration](https://void.cloud/integrations/cloudflare). Select your own account and verify the deployment target before publishing.

   ```sh
   vp install
   vpx void connect --platform cloudflare
   vpx void cloudflare status
   vp check
   vp test
   vp run build
   ```

4. Run `vpx void deploy --platform cloudflare` to publish. This creates a public Worker and uses your account quotas. Keep the generated `void.lock.json` with your fork, including the SQLite Durable Object migration. Keep credentials and generated runtime directories out of Git.

The deployment serves the frontend, `POST /api/sessions`, `POST /api/editor/:id` and the WebSocket route at `/rooms/:id`. Void provisions the room Durable Object and registers a cleanup job every 15 minutes. This app uses no Spotify developer credentials or external database. Check the [capacity estimates](cloudflare-cost.md) before opening your endpoint to others.

## Point the extension at your Worker

Use the HTTPS origin printed by the deploy command. Replace the example below with your own hostname. Do not append an overlay path, a token or a query string.

```sh
BOXSCAST_ORIGIN=https://boxscast.example.com vp run build:extension
BOXSCAST_ORIGIN=https://boxscast.example.com vpx tests/bundle.ts
```

In PowerShell, use the same environment variable syntax as the loopback example and run both commands before removing the variable. The bundle test uses simulated APIs. It checks the build without contacting your server.

Copy `dist/extension/boxscast.js` into Spicetify's `Extensions` directory and apply the configuration. Choose **Connect** on the new origin, then **Open Dashboard** and **Copy OBS URL**. Paste the full URL into OBS. Check the hostname before pasting. A build without `BOXSCAST_ORIGIN` uses the upstream service, including after a later `vp run build`.

## Upgrade an existing room service

1. Keep the Worker origin, Durable Object class, storage and [recovery key](#viewer-recovery-key) stable. Store the key as a [Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/). A local `.env` does not configure production.
2. Upgrade the room service and dashboard before distributing the extension. Verify pairing, URL copy and playback in a private test room. Check that the existing OBS URL still works after the first connection.
3. Replace the extension. The room accepts local preferences once if no configuration was saved. A saved default also counts. After migration, use the paired dashboard for URL changes.
4. If the extension needs rollback, keep the V1 server and use a build with dashboard URL actions. A legacy build with a local Copy button can return a revoked link. Preserve the room data and credentials.

## Verify and maintain the deployment

- Open `/privacy` on the new origin and check the operator details. Confirm that the scheduled cleanup job appears in Cloudflare.
- Run `vpx tests/rooms.ts https://boxscast.example.com` with your actual origin. This creates two synthetic rooms on the target and exercises the live service. The local limit tests stay disabled on remote targets.
- A publisher and viewers authenticate with different tokens in their first WebSocket messages. The latest publisher replaces the previous one. Viewers calculate progress locally and receive corrections every 30 seconds while music plays. A playing snapshot expires after 65 seconds without a correction.
- Keep the Worker hostname, room class and migration history stable when updating. Review the [compatibility checks](compatibility.md) and deploy from the same project with `vpx void deploy --platform cloudflare`.
- The included deployment workflow runs on pushes to `main`. Review its target before enabling Actions in a fork. For CI, configure the scoped `CLOUDFLARE_API_TOKEN` as a GitHub Actions secret and set `CLOUDFLARE_WORKERS_SUBDOMAIN` as a variable if required by Void. Keep secrets out of frontend and extension builds.
