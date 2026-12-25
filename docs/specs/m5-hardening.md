# M5: activity log, settings, hardening, deployment

PRD 5.6, 7, 8; roadmap M5. Backups stay in M6.

## Acceptance
- [x] An administrator reads the activity log, filtered by date, person, action and site, with before and after values
- [x] Someone limited to some sites sees only those sites' entries
- [x] An administrator changes company name, logo, lock period, expiry warning days, delivery lead time and unusual-use threshold, and the app follows them
- [x] Sign-ins, failed codes and exports appear in the activity log
- [x] Twenty failed sign-ins from one address block further attempts from it for 15 minutes
- [x] At first sign-in two-step set-up can be skipped once for 15 days, then is required
- [x] `/health` reports the app and database
- [x] `compose.prod.yaml` serves the app over HTTPS with only Caddy published, the app not running as root and no secrets in the image
- [x] CI builds the production images and scans for secrets
- [x] Runbooks cover first deploy, update, rollback, locked-out administrator and log purge
- [x] A load check with a year of made-up data for 30 sites and 50 users is run and its result recorded (entry target missed by 23 ms at a human pace; see the runbook)

## Decisions
- Settings are one row with typed columns; the fixed values in code remain the defaults.
- The logo is re-encoded to PNG, at most 256px, from PNG, JPEG or WebP up to 1 MB. The public landing page keeps its built-in branding.
- The address limit reads `X-Forwarded-For`, which only Caddy sets in production; the web container is not published.
- No log library: Caddy writes JSON access logs, the app writes one JSON line per server error.
- Deployment to a real server waits for the server and domain (PRD 10).
