# ![Boxscast](brand/banners/github-banner.png)

Show the current Spotify Desktop track in OBS. A Spicetify extension sends playback updates to a private room. An OBS Browser Source displays the title, artists, cover and progress on a transparent 480 × 120 canvas. Audio stays in Spotify.

[Privacy policy](https://boxscast-ext.isntboxs.workers.dev/privacy) · [Self-hosting](docs/self-hosting.md) · [Compatibility](docs/compatibility.md) · [Brand assets](brand/README.md) · [MIT license](LICENSE)

## Install from source

This branch is a V1 release candidate. Use a [matching local server](docs/self-hosting.md#test-on-loopback) or a V1 Worker with URL recovery configured. Building the extension does not update the hosted service.

You need Spotify Desktop with [Spicetify](https://spicetify.app/) already applied, OBS Studio with Browser Source, and [Vite+](https://viteplus.dev/) for the build. The default build uses the hosted service at `https://boxscast-ext.isntboxs.workers.dev`. You can also [use your own server](docs/self-hosting.md).

1. From the repository root, run the following commands.

   ```sh
   vp install
   vp run build:extension
   spicetify -c
   ```

2. Find the directory containing the configuration file printed by `spicetify -c`. Copy `dist/extension/boxscast.js` into its `Extensions` subdirectory.

3. Enable the extension. Applying the configuration restarts Spotify.

   ```sh
   spicetify config extensions boxscast.js
   spicetify apply
   ```

## Connect OBS

1. In Spotify, open **Profile → Boxscast**. With sharing off, **Open Dashboard** shows a sample.
2. Choose **Connect**. When the status reads **Connected**, choose **Open Dashboard**. In the paired browser, select **Copy OBS URL**.
3. In OBS, choose **Sources → + → Browser**. Leave **Local file** off. Paste the entire URL, including the part after `#`. Set the width to **480** and height to **120**.
4. Play a Spotify music track. Ads, local files and podcast episodes clear the overlay.

**Keep the URL private.** Anyone with the complete link can see current and future broadcasts to this room. If you expose it, select **Reset URL**, confirm and replace the URL in each OBS source. Resetting disconnects existing viewers. Turning broadcasting off stops updates but keeps the link valid.

In the Spotify profile menu, the dot beside Boxscast shows the connection state. Gray means off, amber means connecting or retrying, green means connected and red means disconnected. Older Spicetify versions may show a check mark only while connected. Open the popup for the full status.

Choose **Disconnect** to clear the overlay. To edit while Spotify is closed, bookmark the paired dashboard after it opens. The plain `/dashboard` page always uses a sample. In OBS, refreshing a source during a pause keeps the original hide deadline. Choose **Never** in the dashboard to keep paused tracks visible.

## Customize the overlay

| Theme        | Appearance                                                               |
| ------------ | ------------------------------------------------------------------------ |
| Album        | Background and automatic accent based on the cover                       |
| Midnight     | Dark background                                                          |
| Paper        | Light background with dark text                                          |
| Clear        | Transparent background with text shadows                                 |
| Liquid Glass | Translucent panel with reflective edges. The scene behind it stays sharp |

Choose an automatic or custom accent and toggle the album cover, vinyl record and progress bar independently. **Vinyl** is off by default. During playback the record slides halfway out of the cover and turns once every five seconds. With the cover off, the record appears on its own. It stops and disappears on pause. **Hide when paused** supports 5, 10 or 30 seconds. **Never** keeps a paused track visible while connected. The settings preview stays visible when paused and shows a sample if no supported track is available.

On upgrade, Boxscast imports your previous Spotify settings once if the room has no saved configuration. Existing dashboard settings take priority. Use the dashboard to adjust all appearance settings. Changes preview immediately. Wait for **Saved** before closing the tab. Choose **Retry** after a failed save. If another tab changed the settings, choose **Use my changes** or **Use saved version**.

Visit `/dashboard` on your server to try a sample without pairing or sharing playback. Sample changes stay in that tab. Bookmark the room dashboard after pairing to edit or manage your link with Spotify offline. Pairing expires after 30 days. To pair again, open the dashboard from the connected extension. Use **Sign out all browsers** to revoke dashboard access across devices.

## Troubleshooting

| Symptom                                   | What to check                                                                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Boxscast is missing from the profile menu | Check the filename and the `Extensions` directory next to the active Spicetify config. Run `spicetify apply` again.                         |
| Preview works but OBS is blank            | Check **Connected**, play a music track and paste a fresh copy of the complete URL. The preview also works offline with sample data.        |
| Connection says Reconnecting              | Leave broadcasting on while the connection recovers. After a rate limit, allow a minute before trying again.                                |
| Room expired                              | Enable broadcasting again and replace the old OBS URL. Rooms become eligible for cleanup after 90 days without an authenticated connection. |
| OBS still shows an older overlay version  | Refresh the Browser Source once. Keep the same URL unless it was reset or expired.                                                          |

Before reporting a problem, check the [desktop test steps](docs/compatibility.md). Remove private URLs and credentials from screenshots and logs.

## Update or remove

The default build checks [GitHub Releases](https://github.com/mrboxs/boxscast-ext/releases) when it connects or you open the popup while connected, at most once every 24 hours. Spotify announces each newer stable version once. Choose the version number in the popup to browse GitHub Releases. An update link appears beside it when a newer version is available. Local and custom-server builds skip these checks. Updates are manual.

To update, wait for **Saved** in any open dashboard tabs. Rebuild the extension, overwrite the installed `boxscast.js` and run `spicetify apply`. Keep the same server origin to reuse your room.

To remove Boxscast, reset the URL first if you shared it. Choose **Disconnect**, remove the Browser Source, then run the [Spicetify removal commands](https://spicetify.app/docs/customization/extensions/). The trailing minus sign removes the extension from the configuration.

```sh
spicetify config extensions boxscast.js-
spicetify apply
```

You can now delete the installed `boxscast.js`. Uninstalling does not immediately delete room data. See the [privacy policy](PRIVACY.md) for retention and contact details.

## Development

See the [V1 acceptance results](docs/trans-6.md). Run `vp check`, `vp test`, `vp run build` and `vpx tests/bundle.ts`. For the local Worker, deployment instructions and room tests, see [Self-hosting](docs/self-hosting.md). See [Cloudflare capacity and cost](docs/cloudflare-cost.md) for usage assumptions and limits.

## License

Boxscast code is available under the [MIT license](LICENSE). The extension includes the Void license notice. Third-party software, fonts, album art and music retain their respective licenses and rights. Boxscast is an independent project and is not affiliated with Spotify or OBS.
