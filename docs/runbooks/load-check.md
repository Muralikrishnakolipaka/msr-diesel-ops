# Load check

Measures the PRD target: 95% of entry and ledger pages answered in under 500 ms with 50 users. Run only on a throwaway production copy; it refuses if any report exists.

```
docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps \
  -e LOAD_CHECK=yes -e BETTER_AUTH_SECRET=<from .env.production> setup npx tsx scripts/load-check.ts
```
`THINK_MS` is the longest pause before each page (default 3000); `LOAD_USERS` the number of users.

## Result, 25 December 2026
Developer laptop, web and MySQL limited to 2 cores, 30 sites with a year of made-up reports (5 lines a day). No request failed in any run.

| Page, 95th percentile | 50 users, up to 3 s apart | 50 users, up to 15 s apart |
|---|---|---|
| Entry | 3075 ms | 523 ms |
| Ledger | 1526 ms | 445 ms |
| Analytics overview | 2652 ms | 1686 ms |
| Stock and forecast | 2747 ms | 1305 ms |
| Usage | 3595 ms | 2799 ms |

One user alone: entry 68 ms and ledger 19 ms (median).

**Reading:** at a human pace the ledger target is met and entry is just over. Fifty people clicking every second or two is not met; requests queue on the single web process. Not measured on a real server, and report saving was not load-tested.

**If it matters in use:** run two web containers behind nginx, then keep analytics figures per day instead of summing lines on each visit.
