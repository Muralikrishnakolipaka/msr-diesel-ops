# Database

**Status:** The sign-in, role, site, activity-log, list, daily report, issue line and stock adjustment tables exist (`prisma/migrations`); the rest is design. In these, column names are camelCase (the Prisma schema is exact). MySQL 8.4 LTS, InnoDB, `utf8mb4`, strict SQL mode. The Prisma schema becomes the source of truth at M1 and this file is updated in the same pull request as any migration.

## Conventions
Auto-increment integer keys (`user` and the sign-in tables use the text ids Better Auth issues; `audit_log` is `BIGINT`); litres and tonnes as `DECIMAL(14,3)`, never floating point; business dates as `DATE` (Asia/Kolkata); instants as `DATETIME(3)` in UTC; `created_at`, `updated_at` on every mutable table; soft delete (`deleted_at`, `deleted_by`, `delete_reason`) on business data; foreign keys always, `ON DELETE RESTRICT`.

## Tables
| Table | Key columns and constraints |
|---|---|
| `site` | name UQ, code UQ, active, opening_litres NULL, opening_date NULL (both set by the first report) |
| `user` | mobile UQ (`+91…`), full_name, role_id, all_sites, active, must_change_password (plus Better Auth `session`, `account`, `verification`, `two_factor`) |
| `role` | name UQ, is_system |
| `role_permission` | (role_id, permission) PK |
| `user_site` | (user_id, site_id) PK |
| `daily_report` | UQ (site_id, report_date); received, price_per_litre NULL, used, adjustment, opening, closing; status (draft, submitted, verified); submitted_by/at, verified_by/at; trips_day, trips_night, tonnage_day, tonnage_night; remarks; custom JSON; version; created_by |
| `issue_line` | report_id; vehicle_type_id NULL; purpose NULL (legacy non-vehicle rows only); asset_id NULL; registration; litres; start_meter, close_meter, run NULL; meter_unit (hours, km); run_typed; holes, hole_depth_ft NULL; trips; tonnage; breakdown; remarks; vehicleCategory NULL (own, hire; required for new report vehicle writes); custom JSON; position |
| `stock_adjustment` | report_id; litres (signed); reason NOT NULL; created_by |
| `asset` | type_id NULL; make; model; registration; chassis; engine; year; owner; site_id NULL; status_id NULL; status_reason; remarks; registered_on, insurance_on, fitness_on, tax_on, permit_on, pollution_on (DATE NULL); tax_lifetime; sold_on NULL; retired_at NULL; custom JSON; version |
| `asset_assignment` | asset_id; site_id NULL; from_date; to_date NULL (NULL while it is there; closed on move, sale or retirement); moved_by |
| `list_item` | (list_key, label) UQ; position; active. Lists: vehicle_type (shown as machine types, shared with the daily report), machine_status, breakdown_reason |
| `field_definition` | entity (report, line, asset); label; type; required; options JSON; archived_at. Values are stored in `custom` as field id to text |
| `chart` | name UQ; definition JSON (validated against a schema); archived; created_by |
| `dashboard`, `dashboard_chart`, `dashboard_role` | name; charts in order; which roles see it (no rows = everyone with `dashboard.view`) |
| `setting` | setting_key PK; value JSON |
| `backup_destination` | kind (s3, gdrive) UQ; config JSON (not secret); secret (AES-256-GCM); enabled |
| `backup_plan` | One row: daily time, days and months to keep |
| `backup_run` | trigger (schedule, manual); requested_by; status; queued_at, started_at, finished_at; bytes; sha256; error |
| `backup_upload` | run_id; destination (s3, gdrive); status; object_name; error; verified_at; removed_at |
| `audit_log` | at; actor_id; actor_name; action; subject_type; subject_id; subject_name NULL (as it was called then); site_id NULL; address NULL; device NULL; before JSON; after JSON |
| `audit_seal` | seq (place in the chain); audit_id UNIQUE; previous_hash; hash; sealed_at. One per audit entry, written by the worker. INSERT and SELECT only, like `audit_log`. No foreign key: a link must outlive a deleted entry |

The Indent table has a nullable `subcontract` column (migration 0018), using the same enum and display mapping as Payments. New requests must select a value. Existing records remain NULL; the original request ID, uniqueness, and purchase confirmation fields are retained. Migration 0019 appends Barrel and Mtr (displayed as Mtr.) to the UOM enum and adds an integer revision defaulting to zero. Corrections update the existing row and duplicate key, preserve creator and confirmation attribution, increment revision, and append a before/after audit event atomically. Confirmation also increments revision.

## Stock integrity
- `CHECK (received >= 0 AND used >= 0 AND closing >= 0 AND opening >= 0)` and `CHECK (closing = opening + received + adjustment - used)`.
- `used` equals the sum of the report's live lines; `adjustment` equals the sum of its adjustments. Both are written only by the recalculation function.
- Writes for one site are serialised with `SELECT ... FOR UPDATE` on the `site` row. Recalculation walks forward from the edited date.
- A nightly check recomputes every chain and raises an alert on any mismatch.

## Indexes
`daily_report (site_id, report_date)`; `issue_line (report_id)`, `(vehicle_type_id)`; `asset (site_id)`, `(registration)`, each expiry date; `audit_log (at)`, `(subject_type, subject_id)`. Custom fields are not indexed in v1; a chart that needs one scans within its date range.

## Database accounts
| Account | May |
|---|---|
| `msr_app` (web and worker; the worker's dump reads with it) | SELECT, INSERT, UPDATE on business tables; DELETE only on session-type, join and `dashboard_chart` rows; INSERT and SELECT only on `audit_log`; no schema changes |
| `msr_migrate` | schema changes; used only by the migration step |

## Migrations
Prisma Migrate. A merged migration is never edited; fix forward. Unlike the old app, the first migration creates the whole schema, so an empty server can be set up from the repository alone.


## Added at M5
| Table | Holds |
|---|---|
| `app_setting` | One row: company name, logo, lock period, expiry warning days, delivery lead time, unusual-use threshold |

`user.twoStepDueAt`: when the second step stops being optional (ADR-0008).

## Entry hours and change requests
`app_setting.entryFrom/entryTo` hold the supervisor entry hours (empty: no limit). `daily_report.submitLat/Lng/Accuracy` hold where the submitter's device said it was. `change_request` holds a proposed report (the same shape the form sends), who asked, why, from where, and the decision. Requests are never deleted.

## Daily Payments (0012)
| Table | Purpose |
|---|---|
| `payment_batch` | UUID, India payment DATE, creator user FK and name snapshot |
| `payment` | Stable UUID, batch FK, position, site FK (nullable for drafts), supplier, amount DECIMAL(14,2), purpose, reference, independent status/version, remarks and timestamps, soft discard |
| `payment_invoice` | Immutable per-payment revision, private MEDIUMBLOB (≤5 MiB), MIME, byte count and SHA-256; no bytes in list queries |
| `payment_event` | Append-only decision and correction history with before/after fields, actor, timestamp, remarks and invoice revision ID |
| `payment_notification` | Recipient, payment FK, message, unread/read timestamp, when a phone alert is due (empty once dealt with) |
| `push_device` | Session PK and FK (deleted with it), push address and its hash UQ, browser keys. Rows are left out of backups, like sessions |

Indexes cover batch date/creator, site/status, payment history and recipient notifications. The application account receives SELECT/INSERT only for invoice revisions and events. Existing encrypted DB backups include these new tables; measure capacity and prove a restore before deployment. No migration alters diesel, plant or site records. The console diesel clean refuses if payment batches exist.

## Site vehicles and crusher groups (0013)
`issue_line.manualVehicleName` (nullable text) identifies new manually entered vehicles; their registration remains required. `crusherGroup` (nullable name) and `crusherRole` (nullable enum: fuel, jaw, cone, screen) distinguish shared HSD from component readings. The widened `meterKey` supports normalized crusher group/component identities; existing keys and records are unchanged. Existing report/site locking and version checks serialize duplicate validation and writes. See ADR 0012.
