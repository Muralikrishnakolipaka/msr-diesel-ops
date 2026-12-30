---
name: msr-ui-standards
description: Use when building or changing any screen, component or style in this repo. Theme, usability, motion and responsive rules.
---
# Screen standards

Theme and tokens: `docs/DESIGN.md` (Cadra, licensed; the repo stays private). Colours only through the CSS tokens in `src/app/globals.css`; light and dark both. Urbanist, tabular figures. No extra colour sheets over the tokens. Alerts are bright orange (`--bad`), not red.

**Usability**
- Show the result before saving (balance updates as you type).
- Never ask for what the system knows.
- A wrong action is hard, a right one reversible: soft delete with a reason.
- An error sits next to its field, says how to fix it and keeps what was typed.
- Plain words: "Diesel in", "Used", "Left in tank".
- Every control says what it is (a label, or a filter whose first choice names it, like "All sites", with an `aria-label`), has a 40px touch target (44px in daily entry and the bottom bar), keyboard access and visible focus.
- Filters use `AutoForm` and apply when chosen. No Show or Apply button.
- Keep it compact: `docs/DESIGN.md`, "Density and theme". No sentence that explains the screen.

**Layout**: check 360, 768, 1280×720, 1366×768 and 1536×864. Entry screens are designed for a phone first.

**Motion**: only to show a change of state or bring content in once. Transform and opacity, under 400ms in the app. Honour `prefers-reduced-motion`; nothing may be hidden if script fails.

**Public pages** also avoid eyebrow labels, monospace, numbered sections, thin rules, gradients, glass and icon-card rows. Credit every picture in the footer.
