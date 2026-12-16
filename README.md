# ![Boxscast](brand/banners/github-banner.png)

[![Release candidate 1.0.0](https://img.shields.io/badge/release-v1.0.0%20candidate-b9a7ff)](CHANGELOG.md)
[![Downloads on GitHub Releases](https://img.shields.io/badge/download-GitHub%20Releases-c1fa77)](https://github.com/mrboxs/boxscast-ext/releases)
[![MIT license](https://img.shields.io/badge/license-MIT-18152d)](LICENSE)

Show the current Spotify Desktop track in OBS with a transparent **480 × 120** overlay. Connect through Spicetify, customize the overlay in your browser, then close the dashboard. Audio stays in Spotify.

![Midnight, Paper and Liquid Glass overlays showing the same sample track](docs/images/overlays.png)

## Install

You need Spotify Desktop with [Spicetify](https://spicetify.app/) applied and OBS Studio with Browser Source.

**V1 is in release preparation.** Until the hosted rollout is complete, use the [local test setup](docs/compatibility.md#local-worker). The steps below apply once the release asset is published.

1. Download `boxscast.js` from **Assets** on [GitHub Releases](https://github.com/mrboxs/boxscast-ext/releases).
2. Run `spicetify -c` in a terminal. Open the folder containing the configuration file it prints, then copy `boxscast.js` into the `Extensions` folder there.
3. Enable Boxscast and restart Spotify by running both commands.

   ```sh
   spicetify config extensions boxscast.js
   spicetify apply
   ```

## Install from source

With [Vite+](https://viteplus.dev/) installed, run `vp install` and `vp run build:extension` from the repository root. Follow [steps 2 and 3](#install) using `dist/extension/boxscast.js`. This build connects to the hosted service.

## Connect OBS

1. Open **Spotify → Profile → Boxscast → Connect**. Sharing starts off. Opening the dashboard before connecting shows a sample.
2. Once connected, choose **Open Dashboard** and then **Copy OBS URL**.
3. In OBS, select **Sources → + → Browser**. Leave **Local file** off, paste the full URL including everything after `#`, and set the size to **480 × 120**.
4. Play a Spotify track. Ads, local files and podcasts clear the overlay.

<img src="docs/images/spotify.png" width="524" alt="Boxscast popup in Spicetify with playback sharing connected and Open Dashboard available" />

**Keep the OBS URL private.** Anyone with it can view current and future broadcasts. **Disconnect** clears the overlay and leaves the link valid. If the URL leaks, choose **Reset URL** and replace it in every OBS source.

## Customize the overlay

Choose **Album**, **Midnight**, **Paper**, **Clear** or **Liquid Glass**. Pick an automatic or custom accent. Toggle the cover, animated vinyl and progress bar independently. Set **Hide when paused** to 5, 10 or 30 seconds, or **Never**.

![Dashboard showing a sample track, live preview, masked OBS URL and appearance controls](docs/images/dashboard.png)

Changes preview immediately. If edits are pending, wait for **Saved** before closing the tab. If another tab edited the same settings, choose **Use my changes** or **Use saved version**.

Bookmark the paired dashboard to edit while Spotify is closed. Pairing lasts 30 days. Reopen the dashboard from the connected extension to pair again. **Sign out all browsers** revokes dashboard access across devices. The plain `/dashboard` page shows a sample and keeps edits in that tab.

## Troubleshooting

| Problem                    | Try this                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Missing profile menu entry | Check the filename and active Extensions folder, then run `spicetify apply`.                                                   |
| Blank OBS source           | Check **Connected**, play a music track and paste a fresh copy of the full URL. The dashboard can preview sample data offline. |
| Reconnecting               | Leave sharing on. After a rate limit, allow a minute for recovery.                                                             |
| Expired room               | Choose **Retry** and replace the OBS URL. Rooms can expire after 90 days of inactivity.                                        |
| Outdated overlay           | Refresh the Browser Source once.                                                                                               |

Remove private links and credentials from screenshots and logs before reporting a problem.

## Update or remove

Click the version in the popup to open [GitHub Releases](https://github.com/mrboxs/boxscast-ext/releases). The default build checks for updates while connected, at most once a day. Local builds skip automatic checks.

**Update** by replacing the installed `boxscast.js` and running `spicetify apply`. See the [changelog and upgrade notes](CHANGELOG.md) before switching from a preview build.

**Remove** by resetting any shared URL, choosing **Disconnect** and removing the OBS source. Run these commands, then delete the installed `boxscast.js`. See the [privacy policy](PRIVACY.md) for data retention.

```sh
spicetify config extensions boxscast.js-
spicetify apply
```

## Development

[Brand assets](brand/README.md) · [Architecture](docs/boxscast-v1.md) · [Testing](docs/compatibility.md) · [Cloudflare costs](docs/cloudflare-cost.md) · [V1 release checklist](docs/boxscast-release.md)

## License

Boxscast is [MIT licensed](LICENSE) and independent of Spotify and OBS. The extension includes the Void license notice. See **Licenses** in the dashboard for web dependencies. Third-party software, fonts, album art and music retain their respective licenses and rights.
