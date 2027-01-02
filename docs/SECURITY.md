# Security

**Status:** Built and tested through M6. Backups not yet tried against a real bucket or Google account. Not run on a server. An independent review is still advisable before real use.

## Public surface
Landing page, sign-in, health check. Everything else needs a session. MySQL and the worker are not published.

## Permissions
`report.view`, `report.create`, `report.edit`, `report.edit_locked`, `report.verify`, `report.edit_verified`, `report.delete`, `report.export`, `stock.adjust`, `asset.view`, `asset.manage`, `dashboard.view`, `chart.manage`, `user.manage`, `role.manage`, `site.manage`, `list.manage`, `field.manage`, `setting.manage`, `backup.run`, `backup.manage`, `audit.view`.

| Seeded role | Permissions |
|---|---|
| Administrator | all; the last active administrator cannot be removed or demoted |
| Site manager | report view, create, edit, export; asset view; dashboard view |
| Office checker | all sites; report view, verify, edit, export; asset view; dashboard view |
| Viewer | report view, export; asset view; dashboard view |

**Accounts from the server console.** Setup creates none. `scripts/admin.sh` creates a super administrator, sets a password or removes two-step sign-in. It has no permission check: whoever can run Docker on the server already controls the database. Each use is written to the activity log, and nothing in it is reachable from the web.

A user can never grant a permission they do not hold.

## Controls
| Threat | Control |
|---|---|
| Seeing another site's data | One `AccessScope` value, required by every repository query; a test suite that tries every use case as the wrong user. MySQL has no row-level security, so this is application-enforced and the tests are the guard |
| Password guessing | Minimum 10 characters, hashed by Better Auth; 5 failures per mobile number in 15 minutes and 20 per client address, taken from the header nginx sets; no account enumeration |
| Stolen password | Authenticator code (TOTP) required for every user after a one-time 15-day skip (ADR-0008); 10 one-time backup codes; code attempts limited |
| Misuse of admin reset | Password and second-step resets are written to the activity log; a reset forces a new password and ends sessions |
| Stolen session | `HttpOnly`, `Secure`, `SameSite=Lax`; 12 hours, or with "Keep me signed in" 7 days without use and 90 days at most, enforced in the database whatever the cookie says (ADR-0013); ended on deactivation, password reset or role change, and by the person with "Sign out of all devices" |
| Alerts read on a locked phone, or sent to the wrong one | No supplier, amount or site in the text; a device is deleted with its sign-in and left out of backups (ADR-0014) |
| A false push address reaching internal services | Only the browser makers' push services over HTTPS, checked when saved and again when sent |
| Data left on a lost phone | The installed app stores no pages or records, only the no-connection page; passwords are kept by the device's password manager, never by the app. An unlocked phone that is still signed in opens the app: the person signs out of all devices, or an administrator resets them |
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
Sign-ins and failures, every change to business data and settings, exports, backup actions. Append-only at the database grant level. Never stores passwords, tokens or storage secrets. Opening a screen is not recorded.

Each entry keeps the network address and the browser and device type it came from. The address is the one nginx sees; the device is what the browser says of itself. Both are hints, not proof of a person.

The worker ties each entry to the one before with a SHA-256 link in `audit_seal`, normally within seconds (ADR-0016). **Check the log** works the links out again and lists entries changed, deleted or out of order. What this does not do: it cannot stop someone with full control of the server, who could also rebuild every link. A rebuilt log no longer contains a fingerprint noted earlier, so keep fingerprints and backups off the server.

## Personal data
Names, mobile numbers and activity of employees, with the network address and device type of each change. Tell staff that these are kept. No other personal data is planned. Keep the activity log 2 years, then purge by a scheduled job run with the migration account.

## Location
Asked only when a supervisor submits or requests a change; refused without it. It comes from the person's own device, so it can be faked: treat it as a guide. Browsers give it only over HTTPS or on localhost.

## Daily Payments
New `payment.view`, `payment.create`, `payment.approve`, `payment.export` permissions. Seeded Director and Payment user roles create no accounts; existing roles are left unchanged (Administrator retains all permissions for delegation). Decisions also require the authenticated Director role and refuse self-approval. Every query filters by current site scope; drafts are creator-only, corrections require the creator and remain at their submitted site. Approved rows are immutable through the application, except that a Director with access to the site, who did not enter the payment, may withdraw the approval with a reason (ADR-0015). A payment can be removed only from the server console; its row, invoice and history stay. Row locks and conditional versions guard concurrent saves. Financial authorization does not transfer money. Alerts re-read the recipient's access when sent.

Invoices are private DB blobs; independent upload requests are origin-checked and bounded, with the 5 MiB limit and route-only nginx 6 MiB cap. Images are decoded/re-encoded, PDF header/trailer checked (not a malware scan); authenticated file routes use explicit MIME, nosniff, no-store, restrictive CSP and attachment fallback. PDF preview uses the browser's native viewer, never executable HTML in the app. Verify mobile native capture and PDF behavior on actual devices. Backups must be encrypted and restore-tested prior to financial use; benchmark dump memory and storage growth.

## Indent corrections
Request creators with indent.create may edit their own unconfirmed requests; purchase reviewers with indent.confirm may correct both requested and confirmed records. Both require indent.view and current access to the old and new site. A changed site must be active. Correction reasons and before/after snapshots are recorded in Activity; original creator, confirmation identity, and purchase status cannot be rewritten. Revision checks prevent stale edits and confirmation races. Cross-site correction snapshots are visible only to all-sites activity viewers.
