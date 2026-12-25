# Build plan

Each milestone is one or more pull requests and ends in something you can click. Nothing starts before the PRD is frozen.

| # | Slice | Ends when |
|---|---|---|
| M0 | Repository skeleton, CI, design tokens, landing page | Landing page works at 360, 768 and 1280px in light and dark |
| M1 | Schema, sign-in, roles and permissions, app shell; admin users, roles, sites | Admin creates a site manager who signs in with mobile, password and code, and sees only their site |
| M2 | Daily report (as the paper sheet), submit and verify, report history, ledger, adjustments, print and Excel | Stock suite green; three days entered on a phone; back-dated edit carries forward |
| M3 | Plant register, transfers, lists, custom fields, expiry list, Excel import | Admin adds a required field and it appears on the form |
| M4 | KPIs, forecasts, analytics screens, chart builder, dashboards | Forecast and KPI tests pass on known data; admin builds a chart on a custom field; viewer sees own sites only |
| M5 | Activity log screen, hardening, deploy, runbooks | Load check against the PRD targets; app runs on the server |
| M6 | Backups to S3 and Drive (last feature, by owner decision) | Restore drill passes from both destinations |

**Do not enter real business data before M6 is done:** until then nothing protects it.

Risks: Google Drive authorisation needs a Google Cloud project from the client (M6 can ship S3 first if it is late); application-level site isolation depends on the access suite staying complete.
