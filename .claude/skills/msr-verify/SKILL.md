---
name: msr-verify
description: Use before committing, pushing or saying work in this repo is done.
---
# Verify

```bash
npm run lint && npm run typecheck && npm test && npm run build
```
```bash
npm audit --omit=dev --audit-level=high
```

For screen changes, run the production build (`npm start`) and look at it at 360, 768 and 1280px, light and dark. Restart the server after every build: an old server serves the page without styles.

Then check `git status` for files that should not ship (tool state, `.env`, spreadsheets). Report failures as they are.
