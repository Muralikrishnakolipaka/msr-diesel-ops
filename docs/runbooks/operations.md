# Day to day

`dc` below means `docker compose --env-file .env.production -f compose.prod.yaml`.

| Task | How |
|---|---|
| Is it up? | `https://<domain>/health` answers `{"ok":true}` |
| Errors | `dc logs web --since 1h` (one JSON line per error, with the request id nginx logged) |
| Who did what | Activity screen in the app |
| A person forgot their password or lost their phone | Users screen: reset |
| The last administrator is locked out | `dc run --rm --no-deps setup npx tsx scripts/reset-sign-in.ts <mobile>`; hand over the temporary password, which must be changed at sign-in |
| Remove log entries older than 2 years | `dc run --rm --no-deps setup npx tsx scripts/purge-activity.ts`; schedule monthly with cron |
| Certificate | Renews by itself. To check: `dc logs certbot`, or `dc run --rm --no-deps --entrypoint certbot certbot certificates` |
| Disk filling | `df -h`, then `docker image prune` (never `down -v`: it deletes the database) |
