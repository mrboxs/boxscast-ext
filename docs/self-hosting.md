# Self-host Boxscast

Use this guide to run the OBS overlay and room service on your own Cloudflare account. The Spicetify extension connects to the server selected at build time. Each origin has its own broadcast preference, room credentials and appearance settings.

## Viewer recovery key

Set `BOXSCAST_RECOVERY_KEY_V1` to 32 random bytes encoded as 64 hexadecimal characters. Generate independent values for local and production use, for example with `openssl rand -hex 32`. For local tests put `BOXSCAST_RECOVERY_KEY_V1=<local value>` in the ignored root `.env` before starting Void. For production provision the value as a Worker secret before enabling dashboard access. Keep it out of Git, client variables and build artifacts.

The room encrypts the viewer credential with AES-GCM and authenticates the room ID and URL generation. Keep the original key available until all records have been re-encrypted under a newer version. Losing the key prevents copying stored links. It does not invalidate working OBS sources. A room without a recovery copy can import a matching credential when pairing from the original extension. A confirmed dashboard reset requires a configured key and disconnects existing viewers.

## Test on loopback

Install [Vite+](https://viteplus.dev/) and run these commands from the repository root.

```sh
vp install
vp run dev
```

Leave the development server running on `http://127.0.0.1:5173`. In a second terminal, run `vpx tests/rooms.ts`. It creates synthetic rooms and checks authentication, playback, reconnection, dashboard pairing, offline editing, URL recovery, revocation and limits.

To use this server in Spotify, build for the loopback origin. Spotify and OBS must be able to reach that address on the same machine.

```sh
BOXSCAST_ORIGIN=http://127.0.0.1:5173 vp run build:extension
```

In PowerShell, set the variable for the build and remove it afterward.

```powershell
$env:BOXSCAST_ORIGIN = 'http://127.0.0.1:5173'
try { vp run build:extension } finally { Remove-Item Env:BOXSCAST_ORIGIN }
```

Install the generated file using the [installation guide](../README.md#install-from-source). Skip its build step so you keep the custom origin. Closing the dev server interrupts this local overlay.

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

Copy `dist/extension/boxscast.js` into Spicetify's `Extensions` directory and apply the configuration. Turn on broadcasting for the new origin and copy its URL into OBS. Check the hostname before pasting. A build without `BOXSCAST_ORIGIN` uses the upstream service, including after a later `vp run build`.

## Verify and maintain the deployment

- Open `/privacy` on the new origin and check the operator details. Confirm that the scheduled cleanup job appears in Cloudflare.
- Run `vpx tests/rooms.ts https://boxscast.example.com` with your actual origin. This creates two synthetic rooms on the target and exercises the live service. The local limit tests stay disabled on remote targets.
- A publisher and viewers authenticate with different tokens in their first WebSocket messages. The latest publisher replaces the previous one. Viewers calculate progress locally and receive corrections every 30 seconds while music plays. A playing snapshot expires after 65 seconds without a correction.
- Keep the Worker hostname, room class and migration history stable when updating. Review the [compatibility checks](compatibility.md) and deploy from the same project with `vpx void deploy --platform cloudflare`.
- The included deployment workflow runs on pushes to `main`. Review its target before enabling Actions in a fork. For CI, configure the scoped `CLOUDFLARE_API_TOKEN` as a GitHub Actions secret and set `CLOUDFLARE_WORKERS_SUBDOMAIN` as a variable if required by Void. Keep secrets out of frontend and extension builds.
