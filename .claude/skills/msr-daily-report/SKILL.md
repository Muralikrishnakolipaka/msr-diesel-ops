---
name: msr-daily-report
description: Use when working on daily reports, stock, meters, trips, drilling or the plant register. Domain words and rules from the site's paper sheets.
---
# Domain

- **HSD**: diesel. **SMR / CMR**: start / closing meter reading (hours or km). **Dip**: measured tank level. **Tonnage**: metric tonnes moved.
- One report per site per date covers day and night.
- closing = opening + received + adjustment - used. Opening is the previous closing.
- Opening, used and balance may each be typed over the calculated figure; blank means calculated. Differences are flagged.
- used = sum of live lines unless typed. A line has a machine or a purpose (welding).
- Trips and tonnage: per line; day and night totals on the report, mismatch flagged.
- Drilling: holes x depth (feet) = total feet.
- Draft → Submitted → Verified. Changes after submit carry a reason.

Full column mapping and a worked example that must reconcile: `docs/specs/daily-report-sheet.md`.

**Real data** (registers, sheets, phone numbers, registration and chassis numbers) never goes into the repo, fixtures or logs. Make up test values.
