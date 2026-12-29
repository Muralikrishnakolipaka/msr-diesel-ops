# Site vehicles and shared crusher fuel

Daily reports offer active register machines at the selected site, showing machine name/type and registration. Choose a vehicle directly from the dropdown; select + Add Manually for an unregistered vehicle, supplying its name, registration and daily Own/Hire category. Existing entries remain editable according to current report permissions and retain their historical identity even if the asset is moved later.

A report has one active line for a vehicle on a given site/day. Compare normalized registration (case, spaces and punctuation ignored) and register asset ID. Selection excludes vehicles in other rows, including saved lines. Removing a row makes its vehicle selectable again. On the next day the vehicle is available again. Saves and change requests use the same validation under the existing site lock, with registered identities resolved from the database. The error is “This vehicle has already been entered for the selected site and date.” Historical duplicates are not rewritten; unchanged historical duplicate identities may remain, but additional duplicates are refused.

Use + Add crusher group for each physical crusher plant. Give each group a distinct, consistent name, shared HSD, category, shift and remarks. Jaw Crusher, Cone Crusher and Screen have their own SMR, CMR and calculated or manually entered hours; no registrations. A group stores four lines: its fuel allocation and three zero-fuel meter lines. All component fuel is shared, never divided or repeated. Group/component readings are identified by site, normalized group name and component role, so previous readings remain available. Saved sheets and Excel distinguish shared fuel; component fuel rates are not calculated.

## Acceptance
- Open site A: site B's register assets are not listed or accepted on save.
- Pick a vehicle; its registration cannot be added again manually, even using different spacing or case.
- Save, reopen, add a row: reserved vehicles still excluded; remove a row to release it.
- Enter the same vehicle on a different date.
- Add a named crusher group, with shared HSD 600 and readings producing 8.4, 8.7 and 9.53 hours. Calculated use increases by 600 only; no component registration control.
- Add another distinctly named group; meter identities remain independent.
- Save, reopen, submit and inspect print/Excel. Existing manual stock overrides and permissions continue to work.
- At narrow mobile and tablet widths, all inputs and add/remove actions remain available.
