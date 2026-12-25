# Build plan

Each milestone is one or more pull requests and ends in something you can click. Nothing starts before the PRD is frozen.

| # | Slice | Ends when |
|---|---|---|
| M0 | Repository skeleton, CI, design tokens, landing page | Landing page works at 360, 768 and 1280px in light and dark |
| M1 | Schema, sign-in, roles and permissions, app shell; admin users, roles, sites | Admin creates a site manager who signs in and sees only their site |
| M2 | Daily report, issue lines, ledger, adjustments, print and Excel | Stock suite green; three days entered on a phone; back-dated edit carries forward |
| M3 | Plant register, lists, custom fields, expiry list, CSV import | Admin adds a required field and it appears on the form |
| M4 | Chart builder, dashboards, default dashboard | Admin builds a chart on a custom field; viewer sees own sites only |
| M5 | Backups to S3 and Drive, activity log screen, hardening, deploy, runbooks | Restore drill passes from both destinations; load check against the PRD targets |

Risks: Google Drive authorisation needs a Google Cloud project from the client (M5 can ship S3 first if it is late); application-level site isolation depends on the access suite staying complete.
