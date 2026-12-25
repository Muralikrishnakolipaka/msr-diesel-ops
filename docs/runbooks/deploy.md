# Deploy

**Status:** the production containers have been run on a developer machine with the temporary certificate.
Not yet run on a server, and no Let's Encrypt certificate has been issued.

**Do not enter real business data until a backup has been made and restored once** (`backups.md`).

First-time steps are in the [README](../../README.md#deploy-to-a-cloud-server).

`dc` below means `docker compose --env-file .env.production -f compose.prod.yaml`.

## What runs
| Service | Job |
|---|---|
| `nginx` | HTTPS on 443, redirect from 80. Only this publishes ports |
| `certs` | Runs once: makes a temporary certificate with openssl if there is none |
| `certbot` | Renews the Let's Encrypt certificate, checking twice a day |
| `setup` | Runs at each start: migrations, grants, roles, first administrator |
| `web`, `worker`, `mysql` | The app, the backup worker, the database |

nginx: `deploy/nginx/nginx.conf.template` (site), `deploy/nginx/certificates.sh` (which certificate is used;
reloads every six hours to pick up renewals).

If you put a load balancer or CDN in front of nginx, every visitor appears to come from its address, and the
limit on wrong sign-ins per address then applies to everyone together. Configure nginx's real-IP module first.

## Certificate problems
| Check | Command |
|---|---|
| What certificates exist | `dc run --rm --no-deps --entrypoint certbot certbot certificates` |
| Renewal log | `dc logs certbot` |
| Would renewal work? | `dc run --rm --no-deps --entrypoint certbot certbot renew --dry-run --webroot -w /var/www/certbot` |
| nginx settings are valid | `dc exec nginx nginx -t` |

After changing anything under `deploy/nginx/`: `dc up -d --force-recreate nginx`.

## Update
1. Note the running commit: `git rev-parse HEAD`.
2. In the app, press **Back up now** and wait for "Good".
3. `git pull`, then `dc up -d --build`. Migrations run before the app starts.

A server set up before nginx replaced Caddy: run `dc up -d --build --remove-orphans`, then
`./deploy/issue-certificate.sh`, after adding `LETSENCRYPT_EMAIL` to `.env.production`.

## Roll back
`git checkout <noted commit>` and `dc up -d --build`. Migrations are not undone: if the update added one that the
old code cannot live with, restore that backup (`backups.md`).
