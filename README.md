# MSR Diesel Operations

Daily diesel and plant records for M.S.R. Projects & Minerals: site sheets with submit and verify, stock ledger,
machine register with document dates, analytics and charts, roles and sites, activity log, and encrypted backups.

Private repository (see [docs/adr/0004-theme-and-licence.md](docs/adr/0004-theme-and-licence.md)).

> **Do not enter real data on a server until one backup has been made and restored** ([backups](docs/runbooks/backups.md)).

- [Run it on your computer](#run-it-on-your-computer)
- [Deploy to a cloud server](#deploy-to-a-cloud-server)
- [Try the production setup on your computer](#try-the-production-setup-on-your-computer)
- [The first administrator](#the-first-administrator)
- [Add sites and people](#add-sites-and-people)
- [Load your Excel register](#load-your-excel-register)
- [Backups](#backups)
- [Everyday commands](#everyday-commands)
- [If something goes wrong](#if-something-goes-wrong)
- [Project documents](#project-documents)

Everything runs in Docker (Docker Desktop, or Docker Engine with the Compose plugin). Nothing else is installed:
no Node, no MySQL.

## Run it on your computer

```bash
./scripts/dev.sh
```

The first run takes a few minutes. It writes `.env` with random passwords, creates the database and the first
administrator, and starts the app at **http://localhost:3000**. The sign-in is `ADMIN_MOBILE` and `ADMIN_PASSWORD`
from `.env`.

| To | Run |
|---|---|
| Start, or apply changed code | `./scripts/dev.sh` |
| Run the tests | `docker compose run --rm test` |
| Lint and type check | `docker compose run --rm --no-deps web sh -c "npm run lint && npm run typecheck"` |
| See logs | `docker compose logs -f web` |
| Stop (keeps the data) | `docker compose down` |
| **Delete the local database** and start empty | `docker compose down -v` |

## Deploy to a cloud server

Works on any provider that gives you a Linux virtual machine (AWS Lightsail or EC2, DigitalOcean, Azure, Hetzner
and others). nginx serves HTTPS, openssl makes a temporary certificate, and certbot gets the real one from
Let's Encrypt and renews it.

### 1. What you need
- A server with 2 vCPU, 4 GB memory and 40 GB disk, running Ubuntu 24.04.
- A domain or subdomain, for example `diesel.example.com`, with an **A record** pointing to the server's address.
- In the provider's firewall: ports **80** and **443** open to everyone, **22** open to you. Nothing else.
  (Set this at the provider. `ufw` on the server does not block ports that Docker publishes.)
- An email address for certificate warnings.

### 2. Prepare the server
Install Docker Engine and the Compose plugin ([official steps](https://docs.docker.com/engine/install/ubuntu/)),
then clone this repository with a read-only deploy key.

### 3. Write the settings
In the repository folder on the server:

```bash
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs production
```

Open `.env.production` and set:

| Setting | Value |
|---|---|
| `DOMAIN` | `diesel.example.com` (no `https://`) |
| `LETSENCRYPT_EMAIL` | your email address |
| `ADMIN_MOBILE` | the first administrator's 10-digit mobile number |
| `ADMIN_NAME` | their name |

Keep a copy of this file somewhere safe, off the server. Without `BETTER_AUTH_SECRET` every authenticator set-up
is unreadable; without `BACKUP_SECRET_KEY` the storage passwords must be entered again.

### 4. Start
```bash
docker compose --env-file .env.production -f compose.prod.yaml up -d --build
```

The site now answers on HTTPS with a temporary certificate, so the browser warns. That is expected.

### 5. Get the real certificate
Running this accepts [Let's Encrypt's terms](https://letsencrypt.org/repository/). Try a practice run first,
because failed real attempts are rate limited:

```bash
./deploy/issue-certificate.sh --staging
```

The script then prints a command that removes the practice certificate. Run it, then:

```bash
./deploy/issue-certificate.sh
```

`https://diesel.example.com` now opens without a warning. Renewal is automatic.

### 6. Finish
Sign in ([the first administrator](#the-first-administrator)), then set up [backups](#backups).

The nginx settings are in [deploy/nginx/nginx.conf.template](deploy/nginx/nginx.conf.template). The domain is
filled in from `DOMAIN`, so the file needs no editing. Updating, rolling back and certificate problems:
[docs/runbooks/deploy.md](docs/runbooks/deploy.md).

## Try the production setup on your computer

The same containers as the server, at `https://localhost`, with the temporary certificate:

```bash
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs production
```

Set `DOMAIN=localhost` in `.env.production`, then:

```bash
docker compose --env-file .env.production -f compose.prod.yaml up -d --build
```

Accept the browser warning. It needs ports 80 and 443 free, and has its own database, separate from the one
`dev.sh` uses. Do not run `issue-certificate.sh` here.

## The first administrator

Created automatically the first time the system starts, from `ADMIN_MOBILE`, `ADMIN_NAME` and `ADMIN_PASSWORD`
in the settings file (`.env` locally, `.env.production` on a server). Change those **before** the first start;
afterwards they are ignored.

1. Open the site and sign in with that mobile number and password.
2. Choose a new password (at least 10 characters).
3. Set up two-step sign-in with an authenticator app (Google Authenticator, Microsoft Authenticator and the like),
   and keep the backup codes. You can press **Skip for 15 days** the first time.

Add a second administrator soon, so that one lost phone does not lock everyone out.

## Add sites and people

Sites come first, because people are given access to sites.

**Sites** (under **Manage**, or **More** on a phone): **Add a site**, enter the name and a short code.

**Each person** (under **Users**):
1. Press **Add a user**.
2. Enter their mobile number and name, choose a role, and tick their sites (or **All sites**).
3. Press **Add user**. A temporary password is shown **once**. Give it to them.
4. They sign in with their mobile number and that password, then choose their own.

| Role | Can |
|---|---|
| Administrator | Everything |
| Site manager | Enter and correct daily reports for their sites; see machines and dashboards |
| Office checker | Check and verify submitted reports, correct them, download |
| Viewer | Read and download only |

Roles can be changed or added under **Roles**. From a person's entry under **Users** you can also **Reset
password**, **Reset two-step sign-in** (lost phone) or **Deactivate** them.

## Load your Excel register

This loads **plant and machinery**: machines, their sites, serial and registration numbers, document expiry
dates, status and owner.

1. Sign in as a user with access to all sites who may change machines.
2. Open **Machines**, then **Import from Excel**.
3. Choose the `.xlsx` or `.csv` file (up to 5 MB). Tick **Add sites named in the file that do not exist yet**.
4. Press **Preview**. Nothing is written yet. It shows how many machines would be added and lists rows with problems.
5. To include the problem rows with the unreadable parts left empty, tick **Also import rows with problems** and
   preview again.
6. Press **Import**.

It reads one sheet at a time, choosing **Master Data** if there is one; you can pick another. The header row needs
a **Machine Type** column; the other columns it understands include Make, Model, S. N/Reg. No, Site, YOM, Chassis,
Engine, RC/Invoice date, Fitness, Insurance, Tax, Permit, Pollution, Operational Status, Reg Owner and Remarks.
Importing the same file again does not add the machines twice.

**Past daily diesel entries cannot be loaded from Excel yet.** The daily history starts with what is entered in
the app; each site's first report sets its opening stock.

## Backups

Daily and on demand, encrypted, to S3-compatible storage and/or Google Drive. Set up and restore steps:
[docs/runbooks/backups.md](docs/runbooks/backups.md). Make the encryption key on your own computer and keep it
off the server; without it no backup can be read.

## Monitoring and limits
The app can send traces, metrics and logs to Grafana with OpenTelemetry. It is off until you add an endpoint: [how to connect it](docs/runbooks/observability.md).

On a server, nginx refuses one address that sends requests too fast ("Too many requests"). An unexpected failure shows a reference; search the logs for it:

```bash
docker compose logs web | grep <reference>
```

On a server, add `--env-file .env.production -f compose.prod.yaml` after `docker compose`.

## Everyday commands

On the server, define this once per session:

```bash
dc() { docker compose --env-file .env.production -f compose.prod.yaml "$@"; }
```

| Task | Command |
|---|---|
| Is it up? | open `https://<domain>/health` |
| Status | `dc ps` |
| Errors | `dc logs web --since 1h` |
| Update to the latest code | `git pull` then `dc up -d --build` |
| Restart | `dc restart` |
| Stop (keeps the data) | `dc down` |

**Never run `down -v` on a server: it deletes the database.**

## If something goes wrong

| Problem | What to do |
|---|---|
| The only administrator cannot sign in (server) | `dc run --rm --no-deps setup npx tsx scripts/reset-sign-in.ts <mobile>` |
| The same, on your computer | `docker compose run --rm --no-deps setup npx tsx scripts/reset-sign-in.ts <mobile>` |
| "Too many wrong attempts" | Wait 15 minutes, or have an administrator reset the password |
| Browser warns about the certificate on the server | Step 5 has not succeeded: check the A record and that port 80 is open |
| Port 3000, 80 or 443 already in use | Stop the other program. For development: `WEB_PORT=3001 ./scripts/dev.sh` |

## Project documents

| Read | For |
|---|---|
| [docs/00-prd.md](docs/00-prd.md) | What is being built, and what is not |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System shape and layers |
| [docs/DATABASE.md](docs/DATABASE.md) | Tables and integrity rules |
| [docs/SECURITY.md](docs/SECURITY.md) | Permissions and controls |
| [docs/DESIGN.md](docs/DESIGN.md) | Theme, responsive layout, wording |
| [docs/05-roadmap.md](docs/05-roadmap.md) | Build order |
| [docs/06-pending.md](docs/06-pending.md) | What is left to do, and what is needed from you |
| [docs/runbooks/](docs/runbooks/) | Deploy, backups, day-to-day, load check |
| [docs/adr/](docs/adr/) | Decisions |
| [CLAUDE.md](CLAUDE.md) and [.claude/skills/](.claude/skills/) | Rules and skills for changing this repo with Claude |
