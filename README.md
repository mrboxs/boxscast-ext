# Boxscast

Show Spotify Desktop playback in OBS using Spicetify, Void and Cloudflare Durable Objects.

## Connect OBS

1. Run `vp install` and `vp run build:extension`. Copy `dist/extension/boxscast.js` into the Spicetify `Extensions` directory alongside the config reported by `spicetify -c`.
2. Run `spicetify config extensions boxscast.js` and `spicetify apply`. Spotify will restart.
3. In the Spotify profile menu, open **Boxscast** and enable **Broadcast now playing**. After connecting, choose **Copy OBS URL**.
4. Add a Browser Source in OBS, paste the entire URL including the fragment after `#`, and set its size to 480 × 120. The overlay is transparent until Spotify plays a music track.

The overlay samples the album cover for its colors and scrolls long titles and artist names. When playback pauses it fades out after five seconds. It returns when playback resumes. A disc icon replaces missing covers.

Broadcasting starts disabled. Turning it on sends track ID, Spotify artwork ID, title, artists, duration, position, playback status and timestamp to the configured Worker. OBS loads the cover directly from Spotify’s image CDN. Spotify remembers the toggle across restarts. Turn it off to disconnect. Ads, local files and episodes clear the overlay.

Treat the OBS URL as private. Anyone with the link can view playback. **Reset OBS URL** disconnects current viewers and invalidates the old link. Copy the replacement into OBS. The Phase 1 URL at `/overlay/local` is retired.

## Sessions

The extension creates a room with `POST /api/sessions`. It stores both credentials in Spotify's local storage for that server. There is no account recovery. Clearing storage loses access to the room. The server persists token hashes in the room's Durable Object. Playback lives on the active publisher's socket attachment. No listening history is stored.

Both clients authenticate in their first WebSocket message. The latest publisher replaces an older one. Viewers receive a snapshot, compute progress locally and clear stale playback after 65 seconds. The publisher sends changes, seek corrections and a 30-second sync. Reconnects use exponential backoff with jitter.

## Development

The extension defaults to https://boxscast-ext.isntboxs.workers.dev. To use a local server, run `vp run dev` and build the extension in another terminal with `BOXSCAST_ORIGIN=http://127.0.0.1:5173 vp run build:extension`. Copy the resulting file and refresh Spicetify. Each origin has its own opt-in and session.

Run `vp check`, `vp test` and `vp run build`. For integration tests, run `vpx tests/rooms.ts` against the local server. Passing an explicit origin runs the same checks on that backend and creates two rooms with synthetic data.

Deploy with `vpx void deploy --platform cloudflare` after checking the account with `vpx void cloudflare status`. To use another deployment, set `BOXSCAST_ORIGIN` to its HTTPS origin when building the extension.
