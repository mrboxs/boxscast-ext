# Boxscast privacy policy

Effective 17 December 2026

This policy covers the Boxscast Spicetify extension and the default overlay service at https://boxscast-ext.isntboxs.workers.dev, operated by mrboxs. If you install a build that uses another server, that operator handles your data. Check the host in your OBS URL before sharing playback.

## When you share playback

Broadcasting starts off. Opening the dashboard from the disconnected extension shows a sample without sending playback. Spotify remembers your choice to broadcast across restarts.

When you choose Connect, the extension creates or reuses a room. It sends the Spotify track and artwork identifiers, title, artists, duration, playback position, play or pause state and timestamp. This lets connected viewers show the same track and appearance. The service receives updates even if OBS is closed.

Boxscast sends changes and periodic corrections while music plays. It stops periodic updates when paused. The hide delay controls visibility in the overlay. Connected viewers can still receive paused track metadata after the overlay hides it. Choosing Never keeps the paused track visible. Ads, local files and podcast episodes clear the overlay. Boxscast does not send audio, local file paths, Spotify login credentials or Spotify access tokens.

## Who can see your data

Anyone with the complete OBS URL can view the room while you broadcast, including future playback until you reset the URL or the room expires. People watching your stream or recording can see whatever you display. They do not need the URL to see the rendered overlay.

The URL contains a room ID and a viewer token after the # character. The browser sends the room ID in the page request. The overlay sends the token to the server over the WebSocket to authenticate. The extension uses a separate publisher token. The server processes playback in readable form so it can deliver updates.

Cloudflare hosts the default service. Boxscast uses the connecting IP address to limit requests. Network and operational logs may include IP addresses, request paths with room IDs, timestamps, errors and browser information. Cloudflare describes its practices at https://www.cloudflare.com/privacypolicy/. Boxscast does not include advertising trackers.

The settings preview and OBS can request artwork directly from Spotify's image service at i.scdn.co, even with broadcasting off in the preview or with the cover hidden for color sampling. Spotify's service receives the artwork request and network information such as your IP address.

## Extension updates

After connecting, the default extension checks api.github.com for the latest public Boxscast release at most once every 24 hours. GitHub receives network information such as your IP address. The check omits credentials and sends no playback, room information or installed version. Spotify’s local storage keeps the check time and the last version announced. Local and custom-server builds skip this check. Opening the release link visits GitHub in your browser.

## Dashboard access

Choosing Open Dashboard while connected requests a private, single-use link. It expires after 60 seconds or when that Spotify publisher disconnects. The dashboard removes the grant from the address bar and exchanges it for a room-specific HttpOnly cookie. Keep this link private. Paired browsers can see playback, edit settings and copy or reset the OBS URL even with Spotify closed.

A browser session lasts up to 30 days from pairing. Opening the dashboard again reuses a valid session without extending its expiry. Pairing a fifth browser signs out the oldest one. The server stores hashes of grants, sessions and single-use connection tickets. Tickets expire after 30 seconds. Use Sign out or Sign out all browsers in the dashboard to revoke access. Resetting the OBS URL does not revoke browser sessions.

## Storage and retention

Spotify's local storage holds the room ID, both tokens, and broadcast preference for each server. On upgrade the extension sends any valid previous appearance settings separately to initialize an unsaved room. It keeps the old local copy for rollback. OBS saves the full viewer URL with the source. Copying it also places it on your clipboard. Other software with access to these locations may be able to read it.

The server keeps the current playback snapshot on the publisher connection. It clears that snapshot on disconnect or when the extension clears the track. Boxscast does not build a listening history. Persistent room data includes saved appearance settings, revision and timestamp, token hashes, expiry deadlines and URL reset metadata. To let authorized browsers copy the same URL later, the service also stores an encrypted copy of the viewer token with a separate server key. The original extension can supply the current token during migration or pairing for an older room. The dashboard requests the URL on demand and does not save it in browser storage. A cleanup index stores room IDs and scheduled check times.

Rooms become eligible for deletion after 90 days without an authenticated Spotify, viewer or active editor connection. An open OBS source can keep a room active. A saved browser cookie alone does not keep a room active. Cleanup runs every 15 minutes in batches of up to 40 room and editor checks, so deletion can take longer. Failed checks remain queued for retry. Older rooms created before indexing enter the cleanup schedule on their next final authenticated disconnect. Older rooms that never reconnect can remain unindexed.

## Your controls

Choose Disconnect to stop sending updates and clear connected overlays. To revoke a shared link, choose Reset URL in the paired dashboard, confirm, then replace the URL in OBS. Turning off broadcasting alone keeps the link valid.

To retire a room, reset the URL, turn off broadcasting and remove the old source from OBS. Clear any saved URL copies you control. Resetting a link cannot remove a recording, screenshot or copy already made. Clearing Spotify's local storage can lose access to the room and does not immediately delete server data.

## Contact

For privacy questions or deletion requests, use the public contact options on the maintainer's GitHub profile at https://github.com/mrboxs. Do not post your OBS URL, tokens, logs containing credentials or Spotify account details in a public issue.
