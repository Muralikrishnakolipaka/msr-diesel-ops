# MSR Diesel Operations: invariants

Breaking one is a bug even if tests pass.

1. Every data query takes an `AccessScope`. Site ids never come from the client without being checked against it.
2. Stock figures are calculated. The person entering a day may type opening, used or balance over the calculated one (owner's decision, 29 Dec 2026): a typed figure is kept, carried forward and flagged when it differs.
3. Stock writes for a site happen in one transaction with that site row locked.
4. Saving a report changes lines by id. Never delete-and-reinsert.
5. Business data is soft-deleted. `audit_log` is append-only. The one exception is `scripts/admin.sh clean`, run at the server console to start again (owner's request, 29 Dec 2026).
6. Permissions are checked in the use case, not only in the UI.
7. No SQL built from user input; chart definitions go through the allow-list.
8. No secrets in code, fixtures or logs. No test calls a real cloud account.
9. Litres and tonnes are decimals, never floats.
10. The repository stays private and Cadra notices stay (ADR-0004).
11. Everything runs in Docker: app, database, migrations and tests. No host-installed setup.

Scope: `docs/00-prd.md`. Process: `docs/04-delivery-process.md`. Do not build what section 6 of the PRD cuts.

## Skills
Project skills live in `.claude/skills/`: `msr-feature`, `msr-code-standards`, `msr-ui-standards`, `msr-daily-report`, `msr-verify`. Use them.
