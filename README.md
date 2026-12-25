# MSR Diesel Operations

Daily diesel and plant records for M.S.R. Projects & Minerals. **Built: landing page, sign-in with a second step, users, roles and sites, daily diesel report with submit and verify, ledger, print and Excel, plant register with import and document dates, custom fields, analytics with forecasts, chart builder and dashboards. Activity log, settings, production setup, and encrypted backups to S3 or Google Drive. Do not enter real data until a backup has been restored once (`docs/runbooks/backups.md`). Deploying: `docs/runbooks/deploy.md`.** Private repository (see `docs/adr/0004-theme-and-licence.md`).

| Read | For |
|---|---|
| [docs/00-prd.md](docs/00-prd.md) | What is being built, and what is not |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System shape and layers |
| [docs/DATABASE.md](docs/DATABASE.md) | Tables and integrity rules |
| [docs/SECURITY.md](docs/SECURITY.md) | Permissions and controls |
| [docs/DESIGN.md](docs/DESIGN.md) | Theme, responsive layout, wording |
| [docs/05-roadmap.md](docs/05-roadmap.md) | Build order |
| [docs/adr/](docs/adr/) | Decisions |
| [CLAUDE.md](CLAUDE.md) | Rules that must never break |
| [.claude/skills/](.claude/skills/) | How to change this repo with Claude |

## Run it
Everything runs in Docker (Docker Desktop with Compose). Nothing else is installed on your machine.

```bash
./scripts/dev.sh
```
Then open http://localhost:3000. The first sign-in is `ADMIN_MOBILE` and `ADMIN_PASSWORD` from the generated `.env`; you choose a new password and set up an authenticator app.

| To | Run |
|---|---|
| Run the tests | `docker compose run --rm test` |
| Lint and type check | `docker compose run --rm --no-deps web sh -c "npm run lint && npm run typecheck"` |
| See logs | `docker compose logs -f web` |
| Stop | `docker compose down` |
| Start over with an empty database | `docker compose down -v` |

This is a development setup. The production setup (HTTPS, server build) arrives at M5.

## Skills
Project skills for Claude are in `.claude/skills/`.
