# Signed-in UI refresh V2

Owner-approved visual refresh, 2 January 2027. Based on main ca8cea3e8b8bbacca077c9796a74017b82b25e1b (Indent subcontractor and prior fixes).

- [ ] Signed-in screens use a restrained navy, neutral background, white/dark surface and compact enterprise typography, with accessible keyboard and touch controls.
- [x] Desktop uses the same Manage menu at every width; mobile keeps the existing bottom navigation and More, including all authorised destinations and reviewer counts.
- [x] Overview presents five clickable fleet counts, working share of all machines, a labelled status distribution, and category cards with existing machine illustrations, individual count links and status-not-set details.
- [x] Action centre preserves existing permission-scoped counts, links, and director payment priority. No new queries, state calculations, or background notification logic.
- [x] Site/date filters, Excel/PDF links, dark mode, chart interactions, and all record forms are preserved; no schema, migrations, API, access or data change.
- [x] Check viewports 360, 768, 1280, 1366 and 1536; check dark and light. Presentation fixtures use illustrative, not production, data.
- [ ] Deploy only after owner review. Tag the current running web and worker images locally before cutover, keep their IDs and the previous commit. Revert only this PR if the design is rejected; do not restore MySQL.

## Verification

Targeted presentation tests, TypeScript, ESLint and optimized build passed. Browser fixtures checked the stated viewports plus 1920px, without horizontal page overflow. The full non-database test run had one existing worker-load environment failure (tsx socket EPERM); database integration tests were skipped in this environment. Live role, export and form smoke checks remain part of deployment acceptance.

## Rollback

This is a presentation-only change. Prefer a new revert PR of this change on the current main so later fixes are retained. If an immediate rollback is needed, redeploy the recorded previous web/worker images using a compose override, with no database migration, deletion or restore, then verify health. Keep the image tags until acceptance. Never reset shared main or overwrite newer business data.
