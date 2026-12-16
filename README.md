# ![Boxscast](brand/banners/github-banner.png)

Show the current Spotify Desktop track in OBS with a transparent **480 × 120** overlay. Connect through Spicetify, customize the overlay in your browser, then close the dashboard. Audio stays in Spotify.

[Privacy](PRIVACY.md) · [Brand assets](brand/README.md) · [MIT license](LICENSE)

## Install from source

This is a **V1 release candidate**. The default build connects to the hosted Boxscast service. Until the V1 rollout is complete, use the [local test setup](docs/compatibility.md#local-worker) to try the full workflow.

You need Spotify Desktop with [Spicetify](https://spicetify.app/) applied, OBS Studio with Browser Source, and [Vite+](https://viteplus.dev/).

1. Run these commands from the repository root.

   ```sh
   vp install
   vp run build:extension
   spicetify -c
   ```

2. Copy `dist/extension/boxscast.js` into the `Extensions` folder beside the configuration file printed by `spicetify -c`.
3. Enable Boxscast. Applying the configuration restarts Spotify.

   ```sh
   spicetify config extensions boxscast.js
   spicetify apply
   ```

## Connect OBS

1. Open **Spotify → Profile → Boxscast → Connect**. Sharing starts off. Opening the dashboard before connecting shows a sample.
2. Once connected, choose **Open Dashboard** and then **Copy OBS URL**.
3. In OBS, select **Sources → + → Browser**. Leave **Local file** off, paste the full URL including everything after `#`, and set the size to **480 × 120**.
4. Play a Spotify track. Ads, local files and podcasts clear the overlay.

**Keep the OBS URL private.** Anyone with it can view current and future broadcasts. **Disconnect** clears the overlay and leaves the link valid. If the URL leaks, choose **Reset URL** and replace it in every OBS source.

## Customize the overlay

Choose **Album**, **Midnight**, **Paper**, **Clear** or **Liquid Glass**. Pick an automatic or custom accent. Toggle the cover, animated vinyl and progress bar independently. Set **Hide when paused** to 5, 10 or 30 seconds, or **Never**.

Changes preview immediately. Wait for **Saved** before closing the tab. If another tab edited the same settings, choose **Use my changes** or **Use saved version**.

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

**Update** by repeating the [install steps](#install-from-source) with the same server origin. Replace the old file after saving dashboard edits. On first upgrade, existing dashboard settings take priority over imported Spotify preferences.

**Remove** by resetting any shared URL, choosing **Disconnect** and removing the OBS source. Run these commands, then delete the installed `boxscast.js`. See the [privacy policy](PRIVACY.md) for data retention.

```sh
spicetify config extensions boxscast.js-
spicetify apply
```

## Development

[Architecture](docs/boxscast-v1.md) · [Testing](docs/compatibility.md) · [Cloudflare costs](docs/cloudflare-cost.md) · [V1 release checklist](docs/boxscast-release.md)

## License

Boxscast is [MIT licensed](LICENSE) and independent of Spotify and OBS. The extension includes the Void license notice. Third-party software, fonts, album art and music retain their respective licenses and rights.
