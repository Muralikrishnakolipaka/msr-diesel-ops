# Deploy

**Status:** tried on a developer machine only, with a self-signed certificate. Not yet run on a server.

**Do not enter real business data until backups (M6) are in place.**

## Needed
- A Linux server (2 vCPU, 4 GB) with Docker and the Compose plugin.
- A domain name pointing at it. Ports 80 and 443 open; nothing else except SSH.

## First time
1. Clone the repository on the server with a read-only deploy key.
2. Write the settings file:
   `docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs production`
3. In `.env.production` set `DOMAIN` and `ADMIN_MOBILE`.
4. Start: `docker compose --env-file .env.production -f compose.prod.yaml up -d --build`
5. Open `https://<domain>`, sign in with `ADMIN_MOBILE` and `ADMIN_PASSWORD`, change the password, set up the second step.
6. Remove the value of `ADMIN_PASSWORD` from your notes; it no longer works.

Keep a copy of `.env.production` somewhere safe and off the server. Losing `BETTER_AUTH_SECRET` makes every authenticator set-up unreadable.

## Update
1. Note the running commit: `git rev-parse HEAD`.
2. Until M6, take a dump first:
   `docker compose --env-file .env.production -f compose.prod.yaml exec -T mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction msr' > before-update.sql`
   The file holds all the data: store it safely and delete it when done.
3. `git pull`, then the start command above. Migrations run before the app starts.

## Roll back
`git checkout <noted commit>` and run the start command. Migrations are not undone: if the update added one that the old code cannot live with, restore the dump instead.
