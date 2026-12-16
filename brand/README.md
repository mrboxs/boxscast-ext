# Boxscast identity · Sleeve

The disc rises out of a square sleeve. A single 45° gap separates the two shapes. Carry that diagonal into banners and cover artwork. Keep the viewing area of the OBS overlay free of branding.

[Brand board](board.png) · [One-page guide (PDF)](guide.pdf)

## Choose an asset

| Need                  | File                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Header or signature   | [Horizontal on light](logos/horizontal-light.svg) · [Horizontal on dark](logos/horizontal-dark.svg)     |
| Tall placements       | [Stacked on light](logos/stacked-light.svg) · [Stacked on dark](logos/stacked-dark.svg)                 |
| Name only             | [Wordmark](logos/wordmark-light.svg)                                                                    |
| Project icon          | [Rounded transparent corners](icons/project.png) · [Square avatar for circular crops](icons/avatar.png) |
| Browser and mobile    | [SVG favicon](web/favicon.svg) · [ICO](web/favicon.ico) · [Manifest](web/site.webmanifest)              |
| Repository header     | [1600 × 480 PNG](banners/github-banner.png)                                                             |
| GitHub social preview | [1280 × 640 PNG](banners/social-preview.png)                                                            |
| Link previews         | [1200 × 630 PNG](banners/open-graph.png)                                                                |

The [logo folder](logos/) includes black and white versions of each layout. Each banner and icon has an editable SVG master. Use the square avatar wherever a platform applies its own corner or circle mask. Vite serves [web](web/) from the site root. Keep this folder limited to public browser assets.

## Usage

- Leave at least one spindle-hole diameter of empty space around the artwork. In a wordmark alone, use half the height of the capital B.
- At 16–24 px use the [small symbol](icons/symbol-small.svg) or the dedicated favicon. Use the full symbol from 32 px. Keep horizontal artwork at least 120 px wide, stacked artwork at least 108 px wide and the wordmark at least 88 px wide.
- Use the light variant on white or Paper and the dark variant on Ink or near black. Choose a solid tile over photographs. Preserve the circular hole, diagonal gap, aspect ratio and letter spacing. Avoid outlines, shadows and recoloring individual letters.
- Set interface and editorial copy in Inter, regular for body text and semibold for headings. The wordmark uses custom spacing and outlined Inter Variable at weights 690 and 680 for normal and reversed artwork. See the [Inter license](Inter-OFL.txt).

| Color  | Hex       | RGB           | Role                                |
| ------ | --------- | ------------- | ----------------------------------- |
| Ink    | `#18152D` | 24, 21, 45    | Dark backgrounds and text           |
| Violet | `#6441E8` | 100, 65, 232  | Record on light backgrounds         |
| Iris   | `#B9A7FF` | 185, 167, 255 | Record on dark backgrounds          |
| Lime   | `#D3FA68` | 211, 250, 104 | Sleeve and accents on Ink           |
| Paper  | `#F9F8F4` | 249, 248, 244 | Light backgrounds and reversed text |

Use Ink on Paper or Paper on Ink for reading. Reserve Lime and Iris for dark surfaces. The browser icon has a wider gap and larger hole for small displays.
