# Indent units and corrections (owner, 2 January 2027)

- [ ] UOM options No., L, Set, Barrel and Mtr. appear in new and edit forms; new units are accepted by validation, MySQL, history and both downloads.
- [ ] Records has Edit for authorized users, including past and newly entered rows. Prefill request date, site, subcontractor, description, UOM, quantity and requested supplier. Purchased rows also allow their purchase date and supplier to be corrected by purchase reviewers.
- [ ] Request creators can correct their own unconfirmed items; purchase reviewers can correct requested and purchased items within their sites. Both the old and new site must be permitted; a changed site must be active. Read-only users cannot edit.
- [ ] Preserve record ID, original creator, creation time, purchase status, confirmation actor/time and unknown legacy subcontractor on unrelated edits. Require a correction reason, and keep before/after values and actor in the append-only Activity log in the same transaction.
- [ ] Recompute the existing duplicate key for changed identity fields. Reject duplicates, invalid UOM/quantity/date, inconsistent purchase dates, and stale concurrent edits or confirmations. No delete or reinsert.
- [ ] Migration 0019 appends the new units to the enum and adds revision with default zero. No existing data is deleted or reassigned.

## Verification

Local targeted tests cover all units, edit permissions, historical attribution, audit snapshots, duplicate checks, stale edits and confirmation, and both form states. Responsive render fixtures were checked in light and dark at 360, 768, 1280, 1366 and 1536px. The build and lint are checked before publication. A real MySQL integration test covers the new enum, edit and confirmation paths; run the Docker CI suite before merging because the local workspace has no MySQL or Docker. The full non-database test suite passed 214 tests, skipped 118 integration tests, and hit the pre-existing worker test's tsx IPC EPERM restriction in this environment.

## Deployment and rollback

Take a verified backup before running the additive migration. Deploy the UI refresh and this feature together only after both PRs are merged and CI passes. Once a new UOM is used, old application images may not understand those enum values; a visual rollback should revert the UI-only PR on top of this feature, not downgrade the database or restore an older dump.
