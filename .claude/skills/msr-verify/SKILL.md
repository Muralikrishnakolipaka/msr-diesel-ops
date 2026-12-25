---
name: msr-verify
description: Use before committing, pushing or saying work in this repo is done.
---
# Verify

Everything runs in Docker. Do not run npm or MySQL directly on the host.

```bash
./scripts/dev.sh
```
```bash
docker compose run --rm test
```
```bash
docker compose run --rm --no-deps web sh -c "npm run lint && npm run typecheck && npm run build && npm audit --omit=dev --audit-level=high"
```

The build step rewrites `.next` only inside its own throwaway container. To add a package: `docker compose run --rm --no-deps web npm install <name>`, then `./scripts/dev.sh`.

For screen changes, look at http://localhost:3000 at 360, 768 and 1280px, light and dark.

Then check `git status` for files that should not ship (tool state, `.env`, spreadsheets). Report failures as they are.
