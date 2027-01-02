# Day to day

`dc` below means `docker compose --env-file .env.production -f compose.prod.yaml`.

| Task | How |
|---|---|
| Is it up? | `https://<domain>/health` answers `{"ok":true}` |
| Errors | `dc logs web --since 1h` (one JSON line per error, with the request id nginx logged) |
| Who did what | Activity screen in the app |
| Prove the log was not altered | Activity screen, **Check the log**. Once a month, send the fingerprint it shows to someone outside the server; next time, enter it there |
| Entries stay "not tied in yet" | The worker is down: `dc ps worker`, `dc logs worker --since 10m` |
| A person forgot their password or lost their phone | Users screen: reset |
| Create the first administrator | `./scripts/admin.sh --production create` |
| The last administrator is locked out | `./scripts/admin.sh --production password`, or `two-step` for a lost phone |
| Remove log entries older than 2 years | `dc run --rm --no-deps setup npx tsx scripts/purge-activity.ts`; schedule monthly with cron |
| Certificate | Renews by itself. To check: `dc logs certbot`, or `dc run --rm --no-deps --entrypoint certbot certbot certificates` |
| Disk filling | `df -h`, then `docker image prune` (never `down -v`: it deletes the database) |
