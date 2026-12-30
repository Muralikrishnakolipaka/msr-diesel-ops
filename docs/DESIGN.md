# Design

**Source:** the Cadra theme the owner licensed (OVERSHOOT `177-cadra` v1.0.1). We carry over its tokens, layout and motion into our own React components. See `adr/0004-theme-and-licence.md`.

## Look
Warm off-white paper (never pure white) under a faint mesh; frosted cards with a lit top edge; one solid tile for the key figure on a page; a dark floating dock on desktop; an ink pill marks the current tab. Accent "Ocean". Light and dark themes. Urbanist, as in the theme (self-hosted), tabular figures. Colour on data carries meaning and is always paired with text.

## Tokens (light)
`--bg #efefec`, `--surface #f8f8f6`, `--raised #fcfcfb`, `--text #111111`, `--muted #5c5c5a`, `--ink #111111`, `--accent #bcd4f2`, `--on-accent #0f1f33`, `--iris #2563a8`, `--good #237a48`, `--warn #8f6000`, `--bad #e8590c` (bright orange, the owner's choice over red), card radius 24px, tile 16px, controls fully round, gap 16px. Dark values follow the theme's dark set. Contrast is checked in CI for text tokens.

## Landing page
The public page (`/`) has its own dark telematics look in `src/app/landing.css`, chosen by the owner from a reference. It redefines the tokens for that page only. Anything not yet built (GPS, IoT) is labelled Planned, and example figures are labelled as examples.

## Layout by width
| Width | Navigation | Entry form | Tables |
|---|---|---|---|
| under 640px | Bottom bar, 4 items + More | One card per vehicle, full-width fields, sticky "Left in tank" and Save | Cards |
| 640 to 1023px | Top tabs | Two-column cards | Scroll with pinned first column |
| 1024px and up | Top tabs and side dock | Editable grid | Full table |

Touch targets at least 44px. Numeric fields open the numeric keypad.

## Motion
Purposeful and short (150 to 300 ms): tab pill slides, totals count to the new value, saved rows settle. Landing page may use one staged entrance. Only transform and opacity animate. `prefers-reduced-motion` sets all durations to zero. Nothing is hidden if script fails.

## Words
"Diesel in", "Used", "Left in tank", "Site", "Vehicle", "Machine", "Daily report". Errors say what happened and what to do, next to the field. Destructive actions say what is removed and how to get it back.

## Density and theme
Signed-in screens use Cadra's working sizes (`src/app/(app)/compact.css`): 14px text, one header row, 36px controls with a mouse and 44px with touch. Check at 1366×768, 1536×864 and 1280×720 (common Windows laptop sizes, the last two being 1920×1080 at 125% and 150%), at 768px and at 375px.

Light is the default. The header switch stores the choice in a `theme` cookie, and the server sets `data-theme` on the page, so nothing flashes.

## Home by role
A supervisor (may enter, may not verify) lands on the site list to enter the day. Everyone else who may see figures lands on the dashboard: today's progress, the role's figures and charts, then the sites. A role with payments only goes to Daily Payments.

## Payment analytics
The top of Analytics, for anyone with `payment.view`: four figures (raised, approved, waiting, time to decide), each with its last 14 days as bars; payments per day stacked by status; top suppliers, sites and waiting age. No targets are shown until the business sets some. Drafts are never counted.

## Charts and tables
Every chart mark carries a tooltip (`data-tip`, drawn by one `ChartTip`). Ranked bars sort and, when long, search. Tables use `DataTable`: sort on any column, search, and a filter for each column of repeating words. The payment list sorts on the server, so it orders every page. Printed sheets stay plain.

## Daily Payments
The Daily Payments tab follows Home. Desktop has an editable sheet with local scrolling, phones have labeled individual cards, tablets use compact cards. Status colors use theme tokens; each Director decision has its own confirmation and required remarks for Hold/Clarification. On mobile where Payments is visible, Office check is available in More to keep four readable primary items.
