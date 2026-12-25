# MSR Diesel Operations: Product Requirements (v1.0)

**Status:** Draft, awaiting owner freeze
**Date:** 25 December 2026
**Owner:** Prasanna
**Replaces:** the Flask/PostgreSQL app `msr-diesel-management` (kept as reference only, not ported)

Once frozen, anything not listed in section 5 is out of scope for v1: not built, not designed for.

## 1. Business
M.S.R Project and Minerals runs vehicles and plant across several project sites. Diesel (HSD) is received at a site, issued to vehicles and machines, and reconciled daily. The company needs to know, per site and per day, what came in, where it went and what is left, and which machines and documents need attention.

## 2. Why a rebuild
A code review of the current app (25 December 2026, by reading the code; not run) found problems a patch will not settle:

| Finding | What v1 does instead |
|---|---|
| Updating a saved daily report appears to delete or mismatch vehicle lines | Lines have ids; an update changes only what the user changed |
| Editing an earlier day leaves later balances stale | Balances are calculated, and recalculated forward in one transaction |
| Changing the date on the form can overwrite another day | Each day has its own page address; the date is not an editable form field |
| Public fallback secret key | The app refuses to start without its secrets |
| `.env` and backups can be built into the Docker image | `.dockerignore` and a CI check |
| No tests | Tests required for every rule in section 7 |

## 3. Users and roles
| Role (seeded) | Does |
|---|---|
| Administrator | Everything: users, roles, sites, lists, fields, charts, backups, settings |
| Site manager | Enters and corrects daily data for assigned sites; views their reports and charts |
| Viewer | Read-only dashboards, reports and exports for assigned sites |

Administrators can create more roles from a fixed list of permissions (see `SECURITY.md`). A user belongs to one role and to one or more sites, or to all sites.

## 4. Product principles (design of everyday things)
1. **The screen shows the consequence before saving.** Closing balance updates as you type; a balance below zero is explained next to the field that caused it.
2. **Do not ask for what the system knows.** Opening stock is yesterday's closing.
3. **Make wrong actions hard and right actions reversible.** Removing a line or a day is a soft delete with a reason, and can be restored.
4. **One obvious next action** on each screen. The home screen says which sites have not reported today.
5. **Plain words.** "Diesel in", "Diesel used", "Left in tank". No "record", "entity" or "submit payload".
6. **A phone is the first-class entry device.** Site managers enter data standing next to a tank.

## 5. v1 scope

### 5.1 Public landing page
One page: company name and logo, what the system is for, sign-in. No sign-up, no invented claims or figures (any sample numbers are labelled "Illustrative"). Responsive at phone (360px), tablet (768px) and desktop (1280px and up).

### 5.2 Sign-in and accounts
Username and password. No public sign-up. An administrator creates a user with a temporary password that must be changed at first sign-in. Administrators can reset passwords, deactivate users and end their sessions. Optional two-step sign-in with an authenticator app.

### 5.3 Daily operations
- One **daily report** per site per date: diesel received, issue lines, remarks.
- Issue line: vehicle type (from a list), registration (optional, can pick from the plant register), litres, SMR, CMR, hours/km, trips, tonnage, remarks, breakdown yes/no.
- Opening = previous report's closing. The first report of a site takes an opening figure once.
- A tank dip that disagrees with the books is recorded as a **stock adjustment** with a reason. Opening stock is never typed over.
- Reports older than the lock period (default 3 days, admin setting) need the `report.edit_locked` permission.
- A half-filled form survives a refresh or a dropped connection (kept in the browser until saved).

### 5.4 Ledger and reports
Stock ledger by site and date range; daily report print view; Excel export of both. Text in exports can never run as a formula.

### 5.5 Plant and machinery
Asset register (type, make, model, registration, chassis, engine, year, owner, site, status, idle/breakdown reason) with real date fields for insurance, fitness, tax, permit and pollution. Add, edit, retire. CSV import with a preview before anything is written. Expiring and expired documents list (30 days ahead, admin setting).

### 5.6 Admin panel
- Users, roles and permissions, sites.
- Lists: vehicle types, machine types, statuses, breakdown reasons.
- **Custom fields** on daily report, issue line and asset: text, number, date, choice, yes/no; optional or required; archived, never deleted.
- **Charts and dashboards** (5.7).
- **Backups** (5.8).
- Settings: company name and logo, lock period, expiry warning days.
- Activity log: who changed what, before and after.

### 5.7 Charts and analytics
An administrator builds a chart without writing SQL: choose data (diesel stock, issue lines, assets), a measure (sum, average, count, including number custom fields), a grouping (day, week, month, site, vehicle type, status, choice field), filters, and a shape (number tile, line, bar, donut, table). A live preview shows real data. Charts are placed on dashboards and shown to chosen roles. Every viewer sees only their own sites. Ships with a default dashboard equal to today's: received, used, stock left, 30-day trend, use by vehicle type, breakdowns.

### 5.8 Backups
- Daily scheduled backup (time set by admin, default 02:00 IST) and a "Back up now" button.
- Destinations: S3-compatible storage and Google Drive; either or both.
- Encrypted before leaving the server. Retention set by admin (default 30 daily, 12 monthly).
- History with size, duration, destination and result; a visible warning when the last good backup is older than 26 hours; email on failure if SMTP is configured.
- Restore is a command-line runbook, deliberately not a button.

## 6. Not in v1
| Cut | Reconsider when |
|---|---|
| Superset or any external BI tool | The built-in chart builder cannot answer a real question |
| PostgreSQL, and migrating old data (owner: start fresh) | Never for Postgres |
| Admin-created modules or forms (a full form builder) | Custom fields prove insufficient twice |
| Offline-first or native mobile app | Site connectivity proves too poor for the draft-and-retry behaviour |
| Fuel sensors, GPS, telematics | A customer asks and pays |
| Purchase, billing, payroll, accounting | Separate product decision |
| Telugu or other languages | Site managers ask |
| Restore from the web page | Not planned |
| Multiple companies in one installation | A second customer |

## 7. Rules that must be tested
1. A user can never read or write a site that is not theirs, by any route.
2. Stock never goes below zero on any day; an edit that would cause it is refused and names the day.
3. For every site: closing(day) = opening + received + adjustments - used, and opening(day) = closing(previous day).
4. Saving a report never changes lines the user did not change.
5. Two people saving the same report: the second is told, nothing is silently lost.
6. Every change to business data writes an activity-log entry that the application cannot edit.
7. A permission missing means the server refuses, not only that the button is hidden.
8. A backup counts as successful only after upload is verified.

## 8. Quality targets
| Area | Target (to be measured, not yet verified) |
|---|---|
| Load | 50 signed-in users at once, up to 30 sites |
| Speed | p95 server response under 500 ms on entry and ledger pages; landing LCP under 2.5 s on a mid-range phone |
| Accessibility | WCAG 2.2 AA for contrast, keyboard and labels; reduced motion honoured |
| Recovery | At most 24 hours of data lost; restored within 4 hours following the runbook |
| Browsers | Current Chrome, Edge, Safari, Firefox; Android Chrome and iOS Safari |

## 9. Acceptance
v1 is done when: an administrator creates a site and a site manager; the manager enters three consecutive days on a phone; editing day one updates days two and three; a viewer sees the dashboard for that site only; the administrator adds a custom field and a chart that uses it; a backup lands in both S3 and Google Drive and the restore drill passes from each.

## 10. Needed from the owner before the matching milestone
| Item | By |
|---|---|
| Server (VM) and domain name | M5 |
| S3-compatible bucket and a key limited to it | M5 |
| Google Cloud OAuth client for Drive | M5 |
| Plant register file, if the existing list should be imported | M3 |
| SMTP account for failure emails (optional) | M5 |

## 11. Defaults chosen for you (change before freeze if wrong)
Lock period 3 days; expiry warning 30 days; backup 02:00 IST with 30 daily and 12 monthly kept; two-step sign-in optional; time zone Asia/Kolkata; units litres and tonnes; English only; repository and product name `msr-diesel-ops` / "MSR Diesel Operations".
