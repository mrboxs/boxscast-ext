# Boxscast Studio proposal

**Future work after V1.** Studio would let streamers build custom overlays from templates or a blank canvas. The [current dashboard](../README.md#customize-the-overlay) edits predefined themes.

Prototype locally with simulated playback and local storage. Use the [V1 architecture](boxscast-v1.md) as the starting point for hosted integration. Reuse publisher, pairing, permissions and viewer URL management where possible. Keep experiments isolated from production.

## Product and user flow

A streamer can start with a template and publish immediately. A creator can adapt the typography and colors to their channel. A designer can start with a blank canvas and layer original artwork around live Spotify data. All three use the same visual editor.

1. Open **Spotify → Profile → Boxscast**. The popup shows connection status, **Connect** or **Disconnect**, and **Open Dashboard**. All visual controls live on the website.
2. Connect to share playback, then open the dashboard in a browser. Pair the browser with the room.
3. Choose a template or blank canvas, edit the overlay and preview a simulated or live track.
4. Publish and copy the viewer URL into an OBS Browser Source using the design's canvas dimensions.
5. Close the dashboard. Playback continues in OBS. Reopen the editor later and publish changes to the same URL.

### Editing during a stream

| Action        | Editor                            | OBS                                            |
| ------------- | --------------------------------- | ---------------------------------------------- |
| Edit          | Show changes immediately          | Keep the published design                      |
| Autosave      | Persist the draft                 | Keep the published design                      |
| Publish       | Validate and save a revision      | Load the new revision without changing the URL |
| Discard draft | Restore the last published design | Keep the published design                      |

Live track updates continue independently of design revisions. Closing Studio or disconnecting Spotify should leave the saved design intact. Disconnecting stops playback sharing and clears the live overlay.

## Reference design and acceptance test

The reference is a compact blue-and-white now-playing card. A rounded white panel has a subtle pattern, blue outline, diamond accents and a small illustration overlapping the lower-right corner. A square cover sits to the left of the bold title “blue” and the artist “sole space.” Elapsed and total time flank a striped progress bar along the bottom.

Rebuild the card from a blank canvas with user-supplied artwork. The following layers run from front to back.

| Layer                     | Content                                                    |
| ------------------------- | ---------------------------------------------------------- |
| Decoration and frame      | Separate transparent images above the live elements        |
| Duration and elapsed time | Two independently positioned time labels                   |
| Progress                  | A striped fill clipped to the current playback fraction    |
| Artist and title          | Two text bindings with independent typography and overflow |
| Album cover               | Live artwork with rounded corners                          |
| Pattern and background    | A transparent image over a rounded rectangle               |

- [ ] Build the card entirely in the editor without writing code or baking track data into the artwork.
- [ ] Preserve transparency, layer order and precise positioning after saving and reopening.
- [ ] Switch tracks and confirm that the cover and text change without moving neighboring elements.
- [ ] Test long titles, multiple artists and missing artwork.
- [ ] Play, pause and seek. Check that timestamps and fill stay synchronized.
- [ ] Compare the preview with an OBS Browser Source at the same dimensions, including fonts and transparency.
- [ ] After integration, verify that edits remain private until published and OBS keeps updating with Studio closed.

## Editor experience

Use a top toolbar for undo, redo, preview and publish. Put the element library and layer list on the left, the canvas in the center and properties for the selection on the right. Show the connection and playback controls below the canvas. Treat this layout as a starting point for usability testing.

- **Canvas** — Custom dimensions, transparent checkerboard, simulated scene backgrounds, pan, zoom, fit, grid, snapping and alignment guides.
- **Selection** — Drag, resize, rotate, enter exact coordinates, multi-select, group, ungroup, duplicate, copy, paste and delete. Support keyboard shortcuts and undo/redo.
- **Layers** — Reorder, lock, hide and show. Expose position, dimensions, rotation, opacity, borders, individual corner radii, shadows and playback visibility where applicable.
- **Spotify elements** — Cover, title, artist, elapsed time, duration, remaining time, progress and play/pause indicator. Evaluate album name if available from the extension.
- **Static elements** — Text, image, rectangle, ellipse, line and group. Start with PNG, JPEG and WebP artwork.
- **Typography** — Family, weight, size, spacing, line height, alignment, case, stroke, shadow and color. Test clipping, ellipsis, marquee, shrinking and wrapping.
- **Progress** — Separate track and fill styles. Start with solid and striped fills and custom images. Explore gradients, segments, rounded ends, direction and a custom thumb. Clip the fill so the texture keeps its proportions as playback advances.

## Design boundaries

- Use a shared renderer for preview and OBS. Keep selection handles, snapping and editor controls outside the published scene.
- Store a versioned design document with canvas dimensions, ordered layers and validated playback bindings. Keep live track data out of saved designs.
- Autosave drafts privately. Publish a complete revision to the existing viewer URL. Keep the last working revision visible if assets fail.
- Validate uploads, limit storage and define deletion and recovery before hosting assets. Revisit the [privacy policy](../PRIVACY.md) and [cost model](cloudflare-cost.md) before rollout.

The [original proposal](https://github.com/mrboxs/boxscast-ext/blob/487c7f72f2f2cf18fcbb8539840524f8f97b19f9/docs/boxscast-studio.md) includes draft schemas, storage options and component sketches.

## Roadmap

### M1 — Proof of concept

#### EXP-0 — Technical exploration

- [ ] Audit playback and design boundaries. Compare drag, resize, rotation and selection approaches.
- [ ] Build a local DOM prototype using mock tracks, a custom background and striped progress.
- [ ] Move and resize several elements. Compare the result in OBS and measure performance and bundle size.

**Exit when** the reference layout renders in both contexts and the team can choose a manipulation approach.

### M2 — Creative playground

#### EXP-1 — Design engine

- [ ] Define the versioned schema, element registry, defaults, validation and playback bindings.
- [ ] Render ordered layers, canvas dimensions, text, cover, images, shapes, progress and timestamps.
- [ ] Test rendering and invalid documents with simulated playback.

#### EXP-2 — Editor foundation

- [ ] Build the workspace, toolbar, library, layer panel and contextual inspector.
- [ ] Implement selection, drag, resize, zoom, pan, duplicate, delete, shortcuts and undo/redo.
- [ ] Autosave locally and reopen a design created from scratch.

#### EXP-3 — Creative customization

- [ ] Add typography, overflow, borders, shadows, opacity, image import, frames and textured progress.
- [ ] Add rotation, snapping, alignment, multi-selection and groups.
- [ ] Provide simulated playback controls and run the reference test with local assets.

**Decision point** — Continue to hosted integration if a user can recreate the card without code and a casual streamer can make basic changes easily. Record usability gaps and rendering differences first.

### M3 — Functional MVP

#### EXP-4 — Backend and persistence

- [ ] Extend V1 pairing with design ownership, creation, retrieval, updates, deletion, draft autosave and publishing.
- [ ] Plan migrations, upload validation, quotas, asset cleanup, retention and recovery.
- [ ] Estimate storage and delivery costs against the [existing cost model](cloudflare-cost.md).

#### EXP-5 — Spicetify integration

- [ ] Verify that the existing extension and paired browser supply live playback to the editor without additional Spotify controls.
- [ ] Test reconnects, privacy controls and compatibility with stable clients before removing legacy behavior.

#### EXP-6 — OBS integration

- [ ] Load published revisions at a persistent viewer URL and apply updates without manual refresh.
- [ ] Handle transparent output, fonts, assets, playback synchronization, pause, disconnect and reconnect.
- [ ] Show source dimensions and run the [desktop compatibility checks](compatibility.md) adapted for Studio.

**Exit when** Spotify, Studio and OBS work end to end, including publishing during playback and closing the dashboard.

### M4 — Product experience

#### EXP-7 — Dashboard and templates

- [ ] Add a basic template picker, blank canvas, design management, connection controls and OBS setup guidance.
- [ ] Extend the dashboard with an asset manager, multiple overlays, duplication, a gallery and import/export as scope permits.

**Exit when** both template and blank-canvas journeys work without developer assistance.

### M5 — Release evaluation

#### EXP-8 — Polish and evaluation

- [ ] Review usability, accessibility, memory, bundle size, asset loading and OBS performance.
- [ ] Review storage costs, security, privacy, retention and compatibility.
- [ ] Document deployment, recovery and migration from the stable version.
- [ ] Decide whether to merge, iterate or keep the experiment separate.

## Scope beyond the MVP

Prioritize the editor, custom artwork and typography, progress styling, undo/redo, live preview, draft and publish, a stable OBS URL and basic templates. The full product roadmap extends beyond the first end-to-end test.

**Advanced candidates** include custom font uploads, GIFs, sanitized SVGs, conditional elements, transitions, dynamic colors, circular or waveform-style progress, multiple overlays and template sharing.

**Longer-term ideas** include an animation timeline, community marketplace, collaborative editing, plugins and additional music providers. Revisit these after evaluating the core workflow.
