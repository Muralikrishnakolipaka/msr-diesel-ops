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

Touch targets at least 40px, 44px for daily entry and the bottom bar. Numeric fields open the numeric keypad.

## Motion
Purposeful and short (150 to 300 ms): tab pill slides, totals count to the new value, saved rows settle. Landing page may use one staged entrance. Only transform and opacity animate. `prefers-reduced-motion` sets all durations to zero. Nothing is hidden if script fails.

## Words
"Diesel in", "Used", "Left in tank", "Site", "Vehicle", "Machine", "Daily report". Errors say what happened and what to do, next to the field. Destructive actions say what is removed and how to get it back.

## Density and theme
Signed-in screens use Cadra's working sizes (`src/app/(app)/compact.css`): 14px text, one header row from 1180px, 34 to 36px controls with a mouse and 40px with touch (44px in daily entry and the bottom bar; fields use 16px type on touch so a phone does not zoom in). Cards sit 12px apart. On a phone figure cards are two to a row, tabs and filter lists are one sliding row, and a table row is its name with the rest as short labelled pairs. Nothing explains how to use the screen. Check at 1366×768, 1536×864 and 1280×720 (common Windows laptop sizes, the last two being 1920×1080 at 125% and 150%), at 768px and at 360px.

Light is the default. The header switch stores the choice in a `theme` cookie, and the server sets `data-theme` on the page, so nothing flashes.

## Home by role
A supervisor (may enter, may not verify) lands on the site list to enter the day. Everyone else who may see figures or payments lands on Analytics (`home-of.ts`) and has no separate Home in the menu. Each part of Analytics shows only when the role may see it; the Director reads payments first.

## Analytics
Laid out as Cadra's reporting overview: title with a live status pill, tabs and filters on one row, what is waiting for this person, four figures (ink, accent, two plain), the vehicles table, a trend beside a dial, columns beside a ranking, then every site. Filters apply when chosen (`AutoForm`); there is no Show button.

**Vehicles and machinery**: one row per category with total, working, breakdown, idle and each document split into expired, due soon, valid and no date. Every count links to its vehicles. The state comes from the latest daily entry in the last 14 days, else from the status in Machines; "Not set" appears only when some machine has neither. Below 1100px each category is one line that opens.

**Reports** (`day-reports.ts`): management, office and machine reports, each naming the permissions it needs. Every one can be downloaded to Excel, which is recorded in the activity log.

## Payment analytics
Part of Analytics, for anyone with `payment.view`: four figures (raised, approved, waiting, time to decide), most with their recent days as a line; payments per day stacked by status; top suppliers, sites and waiting age. No targets are shown until the business sets some. Drafts are never counted.

## Charts and tables
Every chart mark carries a tooltip (`data-tip`, drawn by one `ChartTip`). Ranked bars sort and, when long, search; the first bar, and the highest column, take the second series colour. Dates are shown as "09 Jan 2027". Tables use `DataTable`: sort on any column, search, and a filter for each column of repeating words. The payment list sorts on the server, so it orders every page. Printed sheets stay plain.

## Daily Payments
The Daily Payments tab follows Home. Desktop has an editable sheet with local scrolling, phones have labeled individual cards, tablets use compact cards. Status colors use theme tokens; each Director decision has its own confirmation and required remarks for Hold/Clarification. On mobile where Payments is visible, Office check is available in More to keep four readable primary items.

## Signed-in UI V2 (owner approved, 2 January 2027)

The signed-in screen presentation uses the original enterprise refresh in `enterprise-v2.css`: neutral canvas, navy accents, white/dark surfaces, system UI typography, 8–12px corners, and compact spacing. The public landing page and printed report styling are not changed. The existing theme licence and notices remain in force; do not distribute its original source archive.

Desktop now uses Manage for administration at every desktop width instead of switching to an icon dock. The existing mobile bottom navigation, More menu, account, dark mode and DPR review notifications remain. The Home overview replaces the all-machines banner with five linked fleet counts, a labelled working-share distribution, compact category cards and an action centre. All counts and destinations come from the existing authorised data; the percentage means share of machines working, not hours-based utilisation. Fleet breakdown uses a muted red, working green, idle amber and unknown slate; other existing alerts retain their orange warning convention. Keep status labels alongside colour. See [UI V2 acceptance and rollback](specs/ui-ux-v2.md).
