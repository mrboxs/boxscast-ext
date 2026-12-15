# Compatibility checks

The Compatibility workflow runs on pull requests and manual dispatch on Linux, Windows and macOS. Each runner checks the source, runs unit tests, builds both targets and executes the bundled extension against simulated Spicetify and WebSocket APIs. It uses synthetic data and requires no Cloudflare credentials or Spotify account.

## Reproduce locally

1. Run `vp install`, `vp check`, `vp test` and `vp run build`.
2. Run `vpx tests/bundle.ts`. If you built for a custom origin, use the same `BOXSCAST_ORIGIN` when running the check. It verifies opt-in, authentication, offline recovery, restored playback and disabling broadcasting.
3. Start `vp run dev`. In another terminal run `vpx tests/rooms.ts` to check the real WebSocket route, including publisher restart, seeking, refreshing the viewer, revocation and room limits.

## Desktop checks

Record OS, Spotify, Spicetify, OBS and obs-browser versions with each run. Use a private test scene and avoid including credentials or the Browser Source URL in reports.

| Action                                                               | Expected result                                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Start with broadcasting off and open Overlay settings                | Preview works and no room is created                                                       |
| Enable broadcasting, copy the URL and add a 480 × 120 Browser Source | Track and progress appear, with transparency outside the overlay                           |
| Seek, then refresh the Browser Source                                | Progress continues from the new position without restarting the track                      |
| Pause and refresh partway through the hide delay                     | The original deadline still applies                                                        |
| Choose Never and pause for more than 65 seconds                      | The track remains visible until playback changes or the connection closes                  |
| Disable the network, then reconnect                                  | The overlay clears on disconnect and recovers current playback without duplicating updates |
| Restart Spotify with broadcasting enabled                            | The same OBS URL receives the current track                                                |
| Reset the URL                                                        | The old source clears and stays revoked after refresh                                      |
| Turn broadcasting off during reconnect                               | Further retries stop and the preference survives restart                                   |

## Desktop coverage

Linux was exercised with Spotify 1.3.12.2781, Spicetify 2.46.7, OBS 33.0.3 and obs-browser 2.27.6. An isolated OBS scene received synthetic playback, retained progress on refresh, cleared on publisher disconnect and displayed the next publisher's track. Offline events and dropped handshakes were simulated. Windows and macOS still need native Spotify and OBS checks.
