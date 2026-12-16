# Changelog

## 1.0.0 (unreleased)

First public release candidate for Boxscast. Show the current Spotify Desktop track in OBS and customize it from a paired browser.

### Features

- Start or stop sharing in Spotify. The profile menu shows connection status, and the popup explains when playback is paused or unsupported.
- Preview five themes, choose an accent, and toggle album artwork, animated vinyl and progress independently. The overlay shows elapsed and remaining time.
- Save changes to a room and see them in OBS without switching tracks. Keep editing from a paired browser while Spotify is closed.
- Copy or reset the OBS link from the dashboard. Sign out one browser or revoke access for all paired browsers.
- Check for stable releases while connected. The extension prompts you to update manually.

### Upgrading from a preview build

1. If you have pending dashboard edits, wait for **Saved**. Keep your existing Spotify profile and use the same Boxscast service.
2. Replace `boxscast.js` in the active Spicetify Extensions folder and run `spicetify apply`.
3. Connect and open the dashboard from Spotify. The first connection imports previous appearance settings only if the room has no saved configuration.
4. Keep the existing OBS URL. If the source shows an older layout, refresh it once. Resetting the URL revokes all existing sources.

Local test rooms and hosted rooms are separate. A local OBS URL cannot be used with the hosted extension.
