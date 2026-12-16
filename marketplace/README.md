# Boxscast

Show the current track in OBS with a transparent **480 × 120** overlay. Choose a theme, match colors to the album art and toggle animated vinyl, the cover or the progress bar.

![Boxscast dashboard and overlay preview](https://raw.githubusercontent.com/mrboxs/boxscast-ext/main/docs/images/dashboard.png)

## Start sharing

Switching from a manual install? Marketplace reuses your sharing preference. If sharing is on, it resumes when Spotify reloads. Choose **Disconnect** first if you want sharing to stay paused. Disable the manual copy with `spicetify config extensions boxscast.js-` and run `spicetify apply` before installing through Marketplace.

1. Install Boxscast in Marketplace and reload Spotify.
2. Open **Profile → Boxscast**. Sharing starts off on first install. Choose **Connect** if disconnected. When connected, Boxscast sends track information and playback status to the hosted service. Audio stays in Spotify.
3. Select **Open Dashboard**, customize the overlay and choose **Copy OBS URL**.
4. Add a **Browser** source in OBS. Paste the entire URL and set the width to **480** and height to **120**. You can close the dashboard.

Keep the URL private. Anyone with it can view your playback. **Disconnect** stops sharing. **Reset URL** in the dashboard revokes the old link.

[Setup and troubleshooting](https://github.com/mrboxs/boxscast-ext#connect-obs) · [Privacy policy](https://github.com/mrboxs/boxscast-ext/blob/main/PRIVACY.md) · [Releases](https://github.com/mrboxs/boxscast-ext/releases)
