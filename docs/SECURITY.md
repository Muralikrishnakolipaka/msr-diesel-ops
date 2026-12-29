# Security

**Status:** Built and tested through M6. Backups not yet tried against a real bucket or Google account. Not run on a server. An independent review is still advisable before real use.

## Public surface
Landing page, sign-in, health check. Everything else needs a session. MySQL and the worker are not published.

## Permissions
`report.view`, `report.create`, `report.edit`, `report.edit_locked`, `report.verify`, `report.edit_verified`, `report.delete`, `report.export`, `stock.adjust`, `asset.view`, `asset.manage`, `dashboard.view`, `chart.manage`, `user.manage`, `role.manage`, `site.manage`, `list.manage`, `field.manage`, `setting.manage`, `backup.run`, `backup.manage`, `audit.view`.

| Seeded role | Permissions |
|---|---|
| Administrator | all; the last active administrator cannot be removed or demoted |
| Site manager | report view, create, edit, export; asset view; dashboard view. Explicitly assigned sites only; today’s draft may be edited, previous/submitted reports read-only |
| Office checker | all sites; report view, verify, edit, export; asset view; dashboard view |
| Viewer | report view, export; asset view; dashboard view |

**Accounts from the server console.** Setup creates none. `scripts/admin.sh` creates a super administrator, sets a password or removes two-step sign-in. It has no permission check: whoever can run Docker on the server already controls the database. Each use is written to the activity log, and nothing in it is reachable from the web.

A user can never grant a permission they do not hold. Site managers cannot be assigned all sites or permissions beyond the seeded site manager permissions. Legacy all-sites managers see only explicit assignments; an administrator must assign a site if none exists.

## Controls
| Threat | Control |
|---|---|
| Seeing another site's data | One `AccessScope` value, required by every repository query; a test suite that tries every use case as the wrong user. MySQL has no row-level security, so this is application-enforced and the tests are the guard |
| Password guessing | Minimum 10 characters, hashed by Better Auth; 5 failures per mobile number in 15 minutes and 20 per client address, taken from the header nginx sets; no account enumeration |
| Stolen password | Authenticator code (TOTP) required for every user after a one-time 15-day skip (ADR-0008); 10 one-time backup codes; code attempts limited |
| Misuse of admin reset | Password and second-step resets are written to the activity log; a reset forces a new password and ends sessions |
| Stolen session | `HttpOnly`, `Secure`, `SameSite=Lax`; 12 hour lifetime; ended on deactivation, password reset or role change |
| Request floods from one or a few addresses | nginx: 20 requests a second (burst 100), 2 changes a second (burst 20), 100 open connections, 429 beyond; slow clients cut off; 2 MB bodies, 7 MB for the register import. A large network flood needs the hosting provider or a CDN |
| Guessing the password from a stolen session | 5 wrong current passwords in 15 minutes per account |
| Data leaving through telemetry | Off by default; query strings and mobile numbers removed before export (`runbooks/observability.md`) |
| Forged requests | Origin check on every state-changing request |
| Injection | Parameterised queries only; chart definitions are data validated against an allow-list, never SQL from the user |
| Cross-site scripting | React escaping; no raw HTML from data; nonce-based Content-Security-Policy |
| Spreadsheet formula injection | Exported text starting `= + - @`, tab or carriage return is written as text |
| Hostile uploads (logo, CSV) | Type checked from content, size caps, images re-encoded, no SVG uploads, CSV previewed before import; the register import takes at most 5 MB and 5000 rows, and needs `asset.manage` with access to all sites |
| Secrets | Environment only; start-up fails if missing or weak; secret scan in CI; redacted in logs |
| Storage credentials in the database | AES-256-GCM with a key held in the environment; write-only in the admin panel |
| Admin-entered storage address reaching internal services | HTTPS only; private and link-local addresses refused after DNS resolution |
| Stolen backup file | Encrypted with a public key; the private key is never on the server |
| Vulnerable dependencies | Lockfile, `npm audit` in CI and weekly |
| Container compromise | Non-root, minimal image, `.dockerignore` checked in CI |

Response headers: CSP, HSTS, `nosniff`, `frame-ancestors 'none'`, Referrer-Policy, Permissions-Policy; `no-store` on signed-in pages.

## Activity log
Sign-ins and failures, every change to business data and settings, exports, backup actions. Append-only at the database grant level. Never stores passwords, tokens or storage secrets.

## Personal data
Names, mobile numbers and activity of employees. No other personal data is planned. Keep the activity log 2 years, then purge by a scheduled job run with the migration account.

## Location
Asked only when a supervisor submits or requests a change; refused without it. It comes from the person's own device, so it can be faked: treat it as a guide. Browsers give it only over HTTPS or on localhost.
