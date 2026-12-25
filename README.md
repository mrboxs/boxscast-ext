# ![Boxscast](brand/banners/github-banner.png)

[![Release v1.0.0](https://img.shields.io/badge/release-v1.0.0-b9a7ff)](https://github.com/mrboxs/boxscast-ext/releases/tag/v1.0.0)
[![Downloads on GitHub Releases](https://img.shields.io/badge/download-GitHub%20Releases-c1fa77)](https://github.com/mrboxs/boxscast-ext/releases)
[![MIT license](https://img.shields.io/badge/license-MIT-18152d)](LICENSE)

Show the current Spotify Desktop track in OBS with a transparent **480 × 120** overlay. Connect through Spicetify, customize the overlay in your browser, then close the dashboard. Audio stays in Spotify.

![Midnight, Paper and Liquid Glass overlays showing the same sample track](docs/images/overlays.png)

## Install

You need Spotify Desktop with [Spicetify](https://spicetify.app/) applied and OBS Studio with Browser Source.

Boxscast connects to the hosted dashboard and overlay. Use one installation method at a time to avoid running two copies. Both methods remember your sharing preference. To keep sharing paused, choose **Disconnect** before switching. For upgrades, see the [release notes](CHANGELOG.md).

### Spicetify Marketplace

In [Marketplace](https://github.com/spicetify/marketplace), open **Extensions**, search for **Boxscast** by **mrboxs**, choose **Install** and reload Spotify. Open **Profile → Boxscast** and [connect OBS](#connect-obs).

Marketplace searches only the extensions it has loaded. If Boxscast is missing, sort by **Last Updated**, select **Load more** at the bottom and search again. If you still can’t find it, use the manual installation below.

### Manual installation

1. For the **latest release**, download [boxscast.js](https://github.com/mrboxs/boxscast-ext/releases/latest/download/boxscast.js) and [boxscast.js.sha256](https://github.com/mrboxs/boxscast-ext/releases/latest/download/boxscast.js.sha256) to the same folder. For a **specific version**, find it on [GitHub Releases](https://github.com/mrboxs/boxscast-ext/releases) and download both files from its **Assets** section. [Verify the download](#verify-the-download) before installing.
2. On Windows, Linux or macOS, run `spicetify -c` in a terminal. Open the folder containing the configuration file it prints, then copy `boxscast.js` into the `Extensions` folder there. Create it if missing.
3. Enable Boxscast and restart Spotify by running both commands.

   ```sh
   spicetify config extensions boxscast.js
   spicetify apply
   ```

Open **Spotify → Profile → Boxscast** and check that the version matches the release.

### Verify the download

Run the command for your system in the download folder. If verification fails, stop and download both files again from the same [release](https://github.com/mrboxs/boxscast-ext/releases).

| System               | Command                                                                                                         | Expected result   |
| -------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------- |
| Windows (PowerShell) | `(Get-FileHash .\boxscast.js -Algorithm SHA256).Hash -eq (Get-Content .\boxscast.js.sha256 -Raw).Split(' ')[0]` | `True`            |
| Linux                | `sha256sum --check boxscast.js.sha256`                                                                          | `boxscast.js: OK` |
| macOS                | `shasum -a 256 -c boxscast.js.sha256`                                                                           | `boxscast.js: OK` |

## Install from source

With [Vite+](https://viteplus.dev/) installed, run `vp install` and `vp run build:extension` from the repository root. Follow [steps 2 and 3](#manual-installation) using `dist/extension/boxscast.js`. This build connects to the hosted service.

## Connect OBS

1. Open **Spotify → Profile → Boxscast**. Sharing starts off on first install. Choose **Connect** if disconnected. Opening the dashboard before connecting shows a sample.
2. Once connected, choose **Open Dashboard** and then **Copy OBS URL**.
3. In OBS, select **Sources → + → Browser**. Leave **Local file** off, paste the full URL including everything after `#`, and set the size to **480 × 120**.
4. Play a Spotify track. Ads, local files and podcasts clear the overlay.

<img src="docs/images/spotify.png" width="524" alt="Boxscast popup in Spicetify with playback sharing connected and Open Dashboard available" />

**Keep the OBS URL private.** Anyone with it can view current and future broadcasts. **Disconnect** clears the overlay and leaves the link valid. If the URL leaks, choose **Reset URL** and replace it in every OBS source.

## Customize the overlay

In **Appearance**, choose a theme family and a design.

- **Classic** includes Album, Midnight, Paper, Clear and Liquid Glass.
- **Sticker** includes Berry Pop, Space Cat, Mixtape and Matcha.
- **Pixel** includes Pocket, Night Rail, Dungeon and Sunny Farm.

**Auto** follows the album artwork. Pick a preset or enter a custom hex color to keep the accent fixed across tracks. Sticker and Pixel also offer **Original** for the theme’s own palette and **Pick from cover** to keep one color from the current cover. When no track is connected, play or pause the sample to try the illustrated designs.

Toggle the cover, animated vinyl and progress bar independently. Set **Hide when paused** to 5, 10 or 30 seconds, or **Never**.

![Dashboard showing a sample track, live preview, masked OBS URL and appearance controls](docs/images/dashboard.png)

Changes preview immediately. If edits are pending, wait for **Saved** before closing the tab. If another tab edited the same settings, choose **Use my changes** or **Use saved version**.

Bookmark the paired dashboard to edit while Spotify is closed. Pairing lasts 30 days. Reopen the dashboard from the connected extension to pair again. **Sign out all browsers** revokes dashboard access across devices. The plain `/dashboard` page shows a sample and keeps edits in that tab.

## Troubleshooting

| Problem                    | Try this                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Missing profile menu entry | Reload Spotify. For manual installs, check the Extensions folder and run `spicetify apply`.                                    |
| Blank OBS source           | Check **Connected**, play a music track and paste a fresh copy of the full URL. The dashboard can preview sample data offline. |
| Reconnecting               | Leave sharing on. After a rate limit, allow a minute for recovery.                                                             |
| Expired room               | Choose **Retry** and replace the OBS URL. Rooms can expire after 90 days of inactivity.                                        |
| Outdated overlay           | Refresh the Browser Source once.                                                                                               |

Remove private links and credentials from screenshots and logs before reporting a problem.

## Update or remove

Click the version in the popup to open [GitHub Releases](https://github.com/mrboxs/boxscast-ext/releases). The default build checks for updates while connected, at most once a day. Local builds skip automatic checks.

**Marketplace** loads the published extension when Spotify starts. Reload Spotify to pick up an update. If the old version is still cached, try again later. To remove it, reset any shared URL, choose **Disconnect**, remove the OBS source and uninstall Boxscast in Marketplace.

**Manual installs** can update by replacing the installed `boxscast.js` and running `spicetify apply`. See the [changelog and upgrade notes](CHANGELOG.md) before switching from a preview build.

**Remove a manual install** by resetting any shared URL, choosing **Disconnect** and removing the OBS source. Run these commands, then delete the installed `boxscast.js`. See the [privacy policy](PRIVACY.md) for data retention.

```sh
spicetify config extensions boxscast.js-
spicetify apply
```

## Development

The Bun workspace contains the [Spicetify extension](apps/extension/), [TanStack Start website](apps/web/), [native Void Worker](apps/backend/) and [shared contracts](packages/shared/). Use Node 26.12.1, Bun 1.4.5 and Vite+ from the repository root.

1. Run `vp install --frozen-lockfile`. This generates the Worker types and website route tree.
2. Set a [local recovery key](docs/compatibility.md#local-worker) once. Run `vp run dev` to build the local extension and serve the dashboard, overlay and room service at `http://127.0.0.1:5173`. Use `vp run build` followed by `vp run preview` to check the compiled Workers on the same origin.
3. Stop the server before running the [regression checks](docs/compatibility.md#reproduce-locally). The [upgrade test](docs/compatibility.md#upgrade-and-rollback) checks the released extension and original OBS URL across Start and the archived V1 Worker.

[Brand assets](brand/README.md) · [Architecture](docs/boxscast-v1.md) · [Testing](docs/compatibility.md) · [Deployment and rollback](docs/deployment.md) · [Cloudflare costs](docs/cloudflare-cost.md) · [V1 release checklist](docs/boxscast-release.md)

## License

Boxscast is [MIT licensed](LICENSE) and independent of Spotify and OBS. The extension includes the Void license notice. See **Licenses** in the dashboard for web dependencies. Third-party software, fonts, album art and music retain their respective licenses and rights.
