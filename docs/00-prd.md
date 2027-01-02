# MSR Diesel Operations: Product Requirements (v1.1)

**Status:** v1.0 frozen 25 December 2026 (owner). v1.1 adds what the site sheets showed; merging the pull request that carries it accepts it.
**Date:** 25 December 2026
**Owner:** Prasanna
**Replaces:** the Flask/PostgreSQL app `msr-diesel-management` (kept as reference only, not ported)

Once frozen, anything not listed in section 5 is out of scope for v1: not built, not designed for.

## 1. Business
M.S.R. Projects & Minerals runs vehicles and plant across several project sites. Diesel (HSD) is received at a site, issued to vehicles and machines, and reconciled daily. The company needs to know, per site and per day, what came in, where it went and what is left, and which machines and documents need attention.

### How it works today
Each supervisor fills a paper daily working report (day and night shifts together) and sends it by hand. One person retypes every site's figures into Excel, and the plant register is another Excel workbook. Nothing records who changed a figure or when. v1 replaces the retyping with entry at the site and an office check, with a history behind every number. The paper layout and a worked example are in `specs/daily-report-sheet.md`.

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
| Office checker | Sees all sites; verifies submitted reports, follows up missing ones, exports |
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
Mobile number and password, then a second step. No public sign-up, no email, no SMS.
- An administrator creates the user with a mobile number (10-digit Indian numbers, stored as `+91XXXXXXXXXX`) and a temporary password that must be changed at first sign-in.
- **Two-step sign-in:** a 6-digit code from an authenticator app, set up by scanning a QR code at first sign-in, with printable backup codes. Required for everyone, but at first sign-in a person may skip it once for 15 days (owner, 25 December 2026; ADR-0008). "Trust this phone for 30 days" keeps daily use quick.
- **Staying signed in** (owner, 31 December 2026; ADR-0013): "Keep me signed in on this device" lasts until 7 days without use, and 90 days at most. Without it, 12 hours. Anyone can sign out of all their devices at once. Passwords are remembered by the phone's or browser's own password manager, never by the app.
- **Installing:** the site can be installed as an app on phones and computers. It needs a connection; without one it says so.
- A forgotten password or a lost phone is handled by an administrator, who resets the password or the second step. Administrators can deactivate users and end their sessions.
- The mobile number is a sign-in name only; the system does not verify that the person holds it.

### 5.3 Daily operations
- One **daily report** per site per date: diesel received, issue lines, remarks.
- Issue line: vehicle type (from a list), registration (optional, can pick from the plant register), Vehicle Category (Own or Hire, required on each daily vehicle entry), litres, start meter (SMR), closing meter (CMR), hours or km run (calculated from the two readings when both are given), trips, tonnage, remarks, breakdown yes/no.
- Diesel received may carry an optional price per litre, used for cost figures.
- Opening = previous report's closing. The first report of a site takes an opening figure once.
- A tank dip that disagrees with the books is recorded as a **stock adjustment** with a reason. Opening stock is never typed over.
- Supervisors (people who cannot verify) enter only during the hours set in Settings, give their location when submitting, and cannot change a submitted report. Outside those limits they send a change request with a reason, which someone who can verify approves or rejects.
- Reports older than the lock period (default 3 days, admin setting) need the `report.edit_locked` permission.
- A half-filled form survives a refresh or a dropped connection (kept in the browser until saved).
- The form follows the order of the paper report. All totals are calculated.
- **Trips and tonnage by shift:** day and night totals on the report. If they differ from the sum of the lines, the report says so; it does not block saving.
- New issue lines require a vehicle selection. Previously stored diesel-without-machine (purpose-only) lines remain readable and can be retained during correction; no new purpose-only lines.
- **Meter readings:** SMR is the start reading, CMR the closing one, in hours or km by machine type. The start is filled from that machine's last closing; a gap or a backwards reading is flagged. Where no start reading exists, hours or km may be typed and the line is marked "typed".
- **Drilling:** holes and depth per hole in feet; total feet is calculated.

### 5.3a Tracking and checking
- A report is **Draft**, **Submitted** (by the site) or **Verified** (by the office).
- The office sees which sites have not submitted, and a queue of reports to check with their flags.
- Changing a submitted report asks for a reason. Changing a verified one also needs the `report.edit_verified` permission and returns it to Submitted.
- Every report shows its history: who, when, the old value and the new one.

### 5.4 Ledger and reports
Stock ledger by site and date range; daily report print view; Excel export of both. Text in exports can never run as a formula.

### 5.5 Plant and machinery
Asset register (type, make, model, registration, chassis, engine, year, owner, site, status, idle/breakdown reason) with real date fields for insurance, fitness, tax, permit and pollution. Add, edit, retire. Excel or CSV import of the existing plant register, with a preview that lists every row it cannot read (unknown dates, repeated or missing serial numbers, unknown site) before anything is written. Several machines can be added in one save, and several vehicles ticked onto a daily report at once. A machine can be transferred between sites with its history kept, and marked sold. Expiring and expired documents list (30 days ahead, admin setting).

### 5.6 Admin panel
- Users, roles and permissions, sites.
- Lists: vehicle types, machine types, statuses, breakdown reasons.
- **Custom fields** on daily report, issue line and asset: text, number, date, choice, yes/no; optional or required; archived, never deleted.
- **Charts and dashboards** (5.7).
- **Backups** (5.8).
- Settings: company name and logo, lock period, expiry warning days, delivery lead time, unusual-use threshold.
- Activity log: who changed what, before and after. Added 2 Jan 2027 at the owner's request: from which device and address, search, download, and a check that finds entries changed or deleted in the database.

### 5.7 Charts and analytics
An administrator builds a chart without writing SQL: choose data (diesel stock, issue lines, assets), a measure (sum, average, count, including number custom fields), a grouping (day, week, month, site, vehicle type, status, choice field), filters, and a shape (number tile, line, bar, donut, table). A live preview shows real data. Charts are placed on dashboards and shown to chosen roles. Every viewer sees only their own sites. Ships with a default dashboard equal to today's: received, used, stock left, 30-day trend, use by vehicle type, breakdowns.

### 5.8 Analytics, KPIs and forecasts
Added 30 Dec 2026 at the owner's request: Analytics is the home page of everyone who does not enter reports; it opens with a consolidated table of vehicles and machinery by category (total, working, breakdown, idle, each document's expiry) where every count opens its vehicles; and a Reports tab lists day-to-day reports for management, the office and machines.

Every figure can be filtered by date range and site, compared with the previous period, and clicked through to the daily reports behind it. A figure that lacks data says "Not enough data" instead of showing zero.

**Stock**
| KPI | Calculation |
|---|---|
| Left in tank | Latest closing stock per site |
| Days of cover | Left in tank / average daily use over the last 14 reported days |
| Received and used | Litres per day, week, month |
| Book-to-dip difference | Stock adjustments in litres and as % of diesel used |
| Diesel cost | Litres used x weighted average price (only where prices are entered) |

**Usage and efficiency**
| KPI | Calculation |
|---|---|
| Use by site, vehicle type, vehicle | Sum of litres |
| Litres per hour or per km | Litres / hours or km run, per vehicle (needs meter readings) |
| Litres per trip, litres per tonne | Litres / trips; litres / tonnage |
| Top consumers | Vehicles ranked by litres and by litres per hour |

**Fleet and operations**
| KPI | Calculation |
|---|---|
| Breakdown rate | Lines marked breakdown / all lines |
| Repeat breakdowns | Vehicles with 3 or more in 30 days |
| Idle assets | Active assets with no issue line in 14 days |
| Documents expiring | Insurance, fitness, tax, permit, pollution: expired and due within 30 days |
| Reporting discipline | Sites missing today's report; late entries; edits after the lock period |

**Forecasts and warnings** (simple statistics, not machine learning)
| Item | Method | Needs at least |
|---|---|---|
| Expected run-out date | Left in tank / forecast daily use | 14 reported days |
| Order-by date | Run-out date minus delivery lead time (default 2 days) | 14 reported days |
| Diesel needed, next 7 and 30 days | Average of the same weekday over the last 8 weeks, shown with a low-high range | 28 reported days |
| Month-end consumption | Month to date plus forecast for the remaining days | 14 reported days |
| Unusual consumption | A vehicle's litres per hour or km more than 30% above its own 30-day median (threshold is a setting) | 10 readings for that vehicle |
| Unusual day | A site's daily use more than 30% above its 30-day median for that site | 14 reported days |

Each forecast shows its method and, once there is history, how far off it was over the last 30 days. Warnings are prompts to check, not findings of theft or fault.

**Screens:** Overview (all permitted sites), Stock and forecast, Usage and efficiency, Fleet and documents, and administrator-built dashboards (5.7).

### 5.9 Backups (built last)
- Daily scheduled backup (time set by admin, default 02:00 IST) and a "Back up now" button.
- Destinations: S3-compatible storage and Google Drive; either or both.
- Encrypted before leaving the server. Retention set by admin (default 30 daily, 12 monthly).
- History with size, duration, destination and result; a visible warning when the last good backup is older than 26 hours or has failed.
- Restore is a command-line runbook, deliberately not a button.

### 5.10 Telemetry and protection (owner, 26 December 2026)
Traces, metrics and logs through OpenTelemetry, for Grafana. Request rate limits. Every error explained on screen. Acceptance: `specs/m7-observability-hardening.md`.

### Indent subcontractor (owner, 2 January 2027)

New material requests capture the same subcontractor choices as Payments; historical unknown values remain unassigned. See [Indent subcontractor](specs/indent-subcontractor.md).

### Indent units and corrections (owner, 2 January 2027)

Add Barrel and Mtr. and allow authorized corrections of existing and new material requests and confirmed purchases with a reason, audit history, and version checks. See [Indent units and corrections](specs/indent-units-edit.md).

### Daily Payments (v1.2 proposed addition)

Daily payment authorization with independent Director decisions, invoice evidence, clarification, history, notifications and Excel export, following [the approved design spec](specs/daily-payments.md). No automatic bank transfers, accounting, payroll or stock changes. Merge accepts this scope extension.

**Corrections** (owner, 2 January 2027; ADR-0015): invoices are optional, and a Director can withdraw an approval given by mistake.

**Alerts to phones** (owner, 2 January 2027; ADR-0014): a Director is alerted when payments wait for approval and the submitter when one is reviewed, on each device where they turn it on, even with the app closed. Alerts carry no names or amounts.

## 6. Not in v1
| Cut | Reconsider when |
|---|---|
| Superset or any external BI tool | The built-in chart builder cannot answer a real question |
| PostgreSQL, and migrating old data (owner: start fresh) | Never for Postgres |
| Admin-created modules or forms (a full form builder) | Custom fields prove insufficient twice |
| Offline-first or native mobile app (the installable website in 5.2 is neither) | Site connectivity proves too poor for the draft-and-retry behaviour |
| Fuel sensors, GPS, telematics | A customer asks and pays |
| Purchase, billing, payroll, accounting (except the separate daily payment authorization described above) | Separate product decision |
| SMS, WhatsApp or email messages | Admin resets stop being enough |
| Machine-learning forecasts | A year of data shows the simple ones are not good enough |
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
| S3-compatible bucket and a key limited to it | M6 |
| Google Cloud OAuth client for Drive | M6 |
| Confirmation of the current plant register and site list (spellings, sites with no machines listed) | M3 |

**Suggested, not in scope until you say so:** attach a photo of the signed paper report to its daily report, as evidence for the office check.

## 11. Defaults chosen for you (change before freeze if wrong)
Lock period 3 days; expiry warning 30 days; backup 02:00 IST with 30 daily and 12 monthly kept; two-step sign-in required (one 15-day skip at first sign-in), trusted device 30 days; delivery lead time 2 days; unusual-use threshold 30%; time zone Asia/Kolkata; units litres and tonnes; English only; repository and product name `msr-diesel-ops` / "MSR Diesel Operations".
