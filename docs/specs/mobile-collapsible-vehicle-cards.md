# Mobile daily-report vehicle cards

On screens below the existing 1024px desktop-table breakpoint, show a compact summary per vehicle or crusher group with the vehicle name/registration (or group name), category and HSD. A single entry can be expanded at a time. Adding a vehicle, bulk-adding vehicles or adding a crusher group opens the new entry (the first newly added entry for bulk add). Saved complete rows start collapsed; the first incomplete row opens when loading or restoring a draft.

The original desktop table and crusher fields remain visible at 1024px and above. Collapsing is purely a presentation change; all row values, duplicate-vehicle validation, machine selection, existing report actions, crusher component readings and shared HSD remain intact. Native constraint validation opens the first invalid card before focusing the invalid control. Both Save and Save and submit retain the current validation rules and send the entire report, not only the expanded card. No schema, stock calculation, role or backup changes.

## Verification

- Component regression tests cover compact saved summaries, complete registration, manual vehicles, the first incomplete row, and crusher shared HSD counted once.
- After deployment, verify in a phone browser: add two vehicle rows, enter values, alternate between cards, add a crusher group, and confirm entered data survives collapsing. Try saving with a required field missing on a collapsed row, then correct it and save. Check that a laptop still displays its existing table and that all submitted entries remain visible in the saved report.
