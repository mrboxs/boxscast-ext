# Testing Boxscast

## Reproduce locally

Run the source, unit and production bundle checks from the repository root.

```sh
vp install
vp check
vp test
vp run build
vpx tests/bundle.ts
vpx tests/visual.tsx
```

The bundle test simulates Spicetify and WebSocket events. The visual test checks the static theme baseline. Neither exercises desktop playback.

## Local Worker

Install [Vite+](https://viteplus.dev/) and run `vp install` from the repository root before starting the Worker.

1. Set `BOXSCAST_RECOVERY_KEY_V1` once in the ignored root `.env`. Generate a local value with `openssl rand -hex 32`. Keep the production key separate.
2. Run `vp run dev` to build `dist/extension-local/boxscast.js` and start the Worker at `http://127.0.0.1:5173`. If you change `VITE_BOXSCAST_LOCAL_PORT`, restart the server and reinstall the local bundle.
3. In a second terminal, run `vp run test:local` to check the bundle, viewer revocation, reconnects and offline edits.
4. For desktop testing, back up the installed extension and follow the [installation steps](../README.md#install) from step 2 using the local bundle. Restore the original file and run `spicetify apply` when finished. Local and hosted rooms have separate credentials.

## Desktop checks

Follow the [OBS setup](../README.md#connect-obs) with a private test scene and dedicated room. Resetting its URL revokes existing sources. Keep credentials and private links out of reports. Record OS, Spotify, Spicetify, OBS and obs-browser versions.

Use the [V1 desktop acceptance checklist](boxscast-release.md#release-3--desktop-acceptance) for the full workflow. Include these edge cases during the run.

- Before connecting, open the sample dashboard and confirm no room is created.
- Seek, then refresh the Browser Source. Progress should continue from the new position.
- Choose **Never** and pause for more than 65 seconds. The track should remain visible.
- Turn sharing off during a reconnect. Retries should stop and sharing should stay off after restarting Spotify.
- Refresh the old source after resetting its URL. It should stay blank.

## Desktop coverage

The [TRANS-6 run](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/trans-6.md) on 16 December 2026 used Chromium, a simulated player and a local Worker. It covered pairing, editing, simultaneous saves, migration, reset and reconnect. The full V1 workflow still needs a native desktop run.

Linux was exercised with Spotify 1.3.12.2781, Spicetify 2.46.7, OBS 33.0.3 and obs-browser 2.27.6. An isolated OBS scene received synthetic playback, retained progress on refresh, cleared on publisher disconnect and displayed the next publisher's track. Offline events and dropped handshakes were simulated. Windows and macOS still need native Spotify and OBS checks.
