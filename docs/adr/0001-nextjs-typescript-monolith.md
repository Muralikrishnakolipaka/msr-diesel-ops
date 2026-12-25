# ADR-0001: Next.js and TypeScript, one app plus one worker

**Status:** Accepted, 25 December 2026 (owner)

## Context
Small data, few concurrent users, one developer, existing team habits from `broadcast-hub`.
## Decision
One Next.js application with a layered feature structure, and a small Node worker for scheduled jobs. No separate API service.
## Consequences
Less to deploy and secure. A future mobile app or third-party integration would need an API added over the use cases.
## Alternatives considered
Vite with Cadra's code plus Fastify: closest look, but forms and permissions hand-built. Flask on MySQL: least rewrite, weaker fit with theme and standards.
