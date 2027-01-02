# M.S.R Projects & Minerals — Asset Management Group

Daily diesel and plant records for M.S.R Projects & Minerals: site sheets with submit and verify, stock ledger,
machine register with document dates, analytics and charts, roles and sites, activity log, and encrypted backups.

Private repository (see [docs/adr/0004-theme-and-licence.md](docs/adr/0004-theme-and-licence.md)).

> **Do not enter real data on a server until one backup has been made and restored** ([backups](docs/runbooks/backups.md)).

- [Set up on your computer](#set-up-on-your-computer)
- [Set up on a cloud server](#set-up-on-a-cloud-server)
- [Administrator accounts](#administrator-accounts)
- [Try the production setup on your computer](#try-the-production-setup-on-your-computer)
- [Add sites and people](#add-sites-and-people)
- [Load your Excel register](#load-your-excel-register)
- [Backups](#backups)
- [Everyday commands](#everyday-commands)
- [If something goes wrong](#if-something-goes-wrong)
- [Project documents](#project-documents)

Everything runs in Docker. Nothing else is installed: no Node, no MySQL. **No account exists until you create
one**, and there are no default numbers or passwords.

## Set up on your computer

**1. Install** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS or Windows) or Docker Engine
with the Compose plugin (Linux), and Git. Start Docker. On Windows, run the commands in a WSL terminal.

**2. Get the code.** The repository is private, so sign in to GitHub when asked.

```bash
git clone https://github.com/prasannaravva/msr-diesel-ops.git
cd msr-diesel-ops
```

**3. Start the app.**

```bash
./scripts/dev.sh
```

The first run takes a few minutes. It writes `.env` with random passwords, creates the database and roles, and
starts the app at **http://localhost:3000**.

**4. Create your administrator account.**

```bash
./scripts/admin.sh create
```

It asks for your mobile number, your name and a password (typed hidden, at least 10 characters).

**5. Sign in** at http://localhost:3000 using your mobile number and password. Two-step sign-in is optional;
you can enable it from the account menu and keep your backup codes. Enrolled accounts continue to use it.

| To | Run |
|---|---|
| Start, or apply changed code | `./scripts/dev.sh` |
| Run the tests | `docker compose run --rm test` |
| Lint and type check | `docker compose run --rm --no-deps web sh -c "npm run lint && npm run typecheck"` |
| See logs | `docker compose logs -f web` |
| Stop (keeps the data) | `docker compose down` |
| **Delete the local database** and start empty | `docker compose down -v` |

This setup is for development. To run the app on a server, use `deploy.sh` (below).

On a Mac the app answers on this computer only. On a Linux machine `dev.sh` uses the machine's own address and is
reachable from its network; `SERVER_IP=localhost ./scripts/dev.sh` keeps it private.

Only one copy can use port 3000 at a time. Each folder you clone has its own database.

## Set up on a cloud server

Works on any provider that gives you a Linux virtual machine (AWS Lightsail or EC2, DigitalOcean, Azure, Hetzner
and others). nginx serves HTTPS, openssl makes a temporary certificate, and certbot gets the real one from
Let's Encrypt and renews it.

### 1. What you need
- A server with 2 vCPU, 4 GB memory and 40 GB disk, running Ubuntu 24.04.
- A domain or subdomain, for example `diesel.example.com`, with an **A record** pointing to the server's address.
- In the provider's firewall: ports **80** and **443** open to everyone, **22** open to you. Nothing else.
  (Set this at the provider. `ufw` on the server does not block ports that Docker publishes.)
- An email address for certificate warnings.

### 2. Install Docker and get the code
Connect with SSH. Install Docker Engine and the Compose plugin
([official steps](https://docs.docker.com/engine/install/ubuntu/)), and let your user run it:

```bash
sudo usermod -aG docker "$USER"
```

Sign out and in again. Then make a key for the server to read the repository:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N "" && cat ~/.ssh/id_ed25519.pub
```

Add the printed line on GitHub under the repository's **Settings → Deploy keys**, without write access. Then:

```bash
git clone git@github.com:prasannaravva/msr-diesel-ops.git
cd msr-diesel-ops
```

### 3. Deploy
With your own domain and email:

```bash
DOMAIN=diesel.example.com LETSENCRYPT_EMAIL=you@example.com ./scripts/deploy.sh
```

It writes `.env.production` with random passwords, builds, creates the database and roles, and starts everything.
It asks no questions and creates no accounts. The browser warns about the temporary certificate; that is expected.

**Copy `.env.production` somewhere safe, off the server.** Without `BETTER_AUTH_SECRET` every authenticator set-up
is unreadable; without `BACKUP_SECRET_KEY` the storage passwords must be entered again.

### 4. Get the real certificate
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

### 5. Create the administrator
```bash
./scripts/admin.sh --production create
```

Sign in, optionally enable two-step sign-in, then set up [backups](#backups).

The nginx settings are in [deploy/nginx/nginx.conf.template](deploy/nginx/nginx.conf.template). The domain is
filled in from `DOMAIN`, so the file needs no editing. Updating, rolling back and certificate problems:
[docs/runbooks/deploy.md](docs/runbooks/deploy.md).

### If the server already runs a web server
When another site's nginx holds ports 80 and 443, leave it running and put the app behind it. In place of
steps 3 and 4:

```bash
BEHIND_PROXY=yes DOMAIN=diesel.example.com LETSENCRYPT_EMAIL=you@example.com ./scripts/deploy.sh
```

The app then answers only on the server itself, at port 3180 (set `APP_PORT` in `.env.production` to change it).
Copy [deploy/nginx/behind-proxy.conf.example](deploy/nginx/behind-proxy.conf.example) to
`/etc/nginx/conf.d/diesel.example.com.conf`, change the domain, then:

```bash
sudo nginx -t && sudo systemctl reload nginx && sudo certbot --nginx -d diesel.example.com
```

Later updates are the usual `git pull` and `./scripts/deploy.sh`. For other commands in this mode, add
`-f compose.behind-proxy.yaml`, and never start `nginx` or `certbot` from `compose.prod.yaml`.

## Administrator accounts

Run these on the machine where the app is installed. On a server, add `--production` before the word.

| To | Run |
|---|---|
| Create a super administrator | `./scripts/admin.sh create` |
| Change a password (forgotten, or locked out) | `./scripts/admin.sh password` |
| Remove two-step sign-in (lost or new phone) | `./scripts/admin.sh two-step` |
| Remove one payment, such as a test entry | `./scripts/admin.sh remove-payment` |

The first three ask for the mobile number. Changing a password or two-step sign-in signs that person out, and both work for
any account. A super administrator has the **Administrator** role: every permission and every site. Create a
second one, so that one lost phone does not lock everyone out.

`remove-payment` asks for the code shown in Payment History (`PAY-...`), shows the payment and asks you to type
`REMOVE`. The payment leaves every screen, total and export; its record and history stay in the database.

### Start again with an empty database

```bash
./scripts/admin.sh --production clean
```

(Leave out `--production` on your own computer.) It deletes all sites, machines, reports, change requests, history,
settings, backup set-up, custom roles and every account except the **first administrator**, whose password and
two-step sign-in stay. The starter lists and charts are put back. It asks you to type `DELETE`.

Before deleting it saves a copy of the database to `backups/before-clean-<date>.sql`. That file is not encrypted
and holds password hashes: keep it on the server only, and delete it once you no longer need it. To undo a clean:

```bash
docker compose --env-file .env.production -f compose.prod.yaml exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot msr' < backups/before-clean-<date>.sql
```

Everyone else is added in the app, with the role you choose ([below](#add-sites-and-people)).

## Try the production setup on your computer

The same containers as the server, at `https://localhost`, with the temporary certificate:

```bash
DOMAIN=localhost LETSENCRYPT_EMAIL=you@example.com ./scripts/deploy.sh
```

```bash
./scripts/admin.sh --production create
```

Accept the browser warning. It needs ports 80 and 443 free, and has its own database, separate from the one
`dev.sh` uses. Do not run `issue-certificate.sh` here.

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
password**, **Reset two-step sign-in** (lost phone) or **Deactivate** them. Administrators can also **Delete user** to remove login access and revoke credentials while retaining historical attribution. Deleted mobile numbers remain reserved. Administrators can view deleted accounts separately and explicitly restore the same person with new credentials, role and sites. A user must have at least one site (or all sites) before creation or sign-in. Payment user is a fixed role limited to payment entry, history, and payment Excel/PDF downloads.

## Install it as an app

The installed app is named **M.S.R AMG**. Existing installed shortcuts may retain their old name until the browser refreshes their app metadata; if needed, remove and reinstall the shortcut.

- **Android, Windows, Mac (Chrome or Edge):** press **Install app** on the sign-in page or in the menu under your name.
- **iPhone, iPad:** press **Share**, then **Add to Home Screen**, and sign in once inside the app.
- **Mac (Safari):** **File**, then **Add to Dock**.

It needs a connection, and a server with a trusted certificate (step 5): browsers do not install a site they warn about.

On your own device tick **Keep me signed in** and let the browser save the password. You stay signed in until 7 days
without use, 90 days at most. For a lost phone, use **Sign out of all devices** in the menu under your name.

## Payment alerts

Directors can be alerted on their phone when payments wait for approval, and the submitter when one is reviewed.
Each person opens **Payments**, **Notifications** and presses **Turn on**, once per device. On an iPhone, install the
app first. Server set-up and problems: [docs/runbooks/alerts.md](docs/runbooks/alerts.md).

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
| Update to the latest code | `git pull` then `./scripts/deploy.sh` |
| Restart | `dc restart` |
| Stop (keeps the data) | `dc down` |

**Never run `down -v` on a server: it deletes the database.**

## If something goes wrong

| Problem | What to do |
|---|---|
| An administrator cannot sign in | `./scripts/admin.sh password` or `two-step` ([above](#administrator-accounts)) |
| "Too many wrong attempts" | Wait 15 minutes, or have an administrator reset the password |
| Browser warns about the certificate on the server | Step 5 has not succeeded: check the A record and that port 80 is open |
| `docker-credential-osxkeychain: executable file not found` (macOS) | A leftover from another Docker app. Run `export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"` and try again |
| Port 80 or 443 already in use | Another web server is there: [put the app behind it](#if-the-server-already-runs-a-web-server) |
| Port 3000 already in use | Stop the other program, or `WEB_PORT=3001 ./scripts/dev.sh` |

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
