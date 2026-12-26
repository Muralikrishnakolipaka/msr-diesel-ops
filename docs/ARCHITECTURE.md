# Architecture

**Status:** Draft. Decisions are recorded in `adr/`.

```
Phone / tablet / desktop
        |  HTTPS
   nginx (TLS)
        |
   web: Next.js (pages, sign-in, server actions, exports) ----+
                                                              |
   worker: Node (scheduled and on-demand backups)       ----+--> MySQL 8.4
        |
        +--> S3-compatible storage
        +--> Google Drive
```

One repository, one server, Docker Compose: `nginx`, `certbot`, `web`, `worker`, `mysql`. Only nginx publishes ports. Sizing assumption: a 2 vCPU, 4 GB VM (see `runbooks/load-check.md`). The worker has no published port; it takes queued runs from the database.

## Local development
`compose.yaml`: `mysql`, a one-off `setup` (migrations, grants, first administrator), `web` with live reload, and `test` on a separate schema. Nothing runs on the host.

## Sign-in
No `/api/auth` route is mounted. Better Auth is called only from server actions, so every entry point is ours (ADR-0007).

## Layers
Dependencies point inwards only, enforced by lint.

```
app/ (Next routes, components)  ->  src/features/*/application  ->  src/features/*/domain
worker/                         ->          |
                                    src/infrastructure (Prisma, S3, Drive, clock)
```

| Layer | Holds | May import |
|---|---|---|
| `domain` | Pure rules: stock arithmetic, permissions, field validation, chart definitions | nothing outside domain |
| `application` | Use cases (`saveDailyReport`, `runBackup`): authorise, validate, transact, log | domain, ports |
| `infrastructure` | Prisma repositories, storage adapters | application ports |
| `app/` | Rendering and input only; no database access | application |

Features: `identity`, `sites`, `operations` (reports, ledger), `assets`, `fields`, `analytics` (KPIs, forecasts, charts), `backup`, `audit`. A feature never reads another feature's tables; it calls its exported functions.

## Request flow: save a daily report
1. Server action reads the session and parses input with a Zod schema.
2. Use case checks permission and site access.
3. One transaction: lock the site row, check the report's version, apply line changes by id, recalculate balances from that date forward, refuse if any day goes negative, write the activity log.
4. Page re-reads and shows the saved figures.

## Stack
Next.js (App Router) and TypeScript strict; React; Tailwind CSS with design tokens from the theme; Zod; Prisma with MySQL; Better Auth (mobile number sign-in and TOTP two-factor); CSS for motion; Vitest and Playwright; Pino logs; Docker Compose. Exact versions are pinned by the lockfile at M0, using current stable releases.

## Performance
Server-rendered pages; lists paginated (25); indexes listed in `DATABASE.md`; analytics reads are limited to the viewer's sites and at most 366 days, then summed in the domain layer (measured in `runbooks/load-check.md`); static assets cached by hash; fonts self-hosted.

## Telemetry and errors
`src/infrastructure/telemetry` starts OpenTelemetry from `instrumentation.ts` and the worker, only when an endpoint is set. Use `log()` and `count()` from there, not `console`. Unexpected failures in actions and downloads become a sentence with a reference that is also logged (`src/app/unexpected.ts`). nginx answers its own failures from `deploy/nginx/errors`.

## Operations
`/health` (app and database); nginx JSON access logs with a request id, and one JSON line per server error; database migrations run as a separate step before the app starts. Backup history, age and failures show in the admin panel. See `runbooks/`.
