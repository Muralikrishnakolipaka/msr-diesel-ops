# ADR-0007: Sign-in through server actions only; use cases query the database directly

**Status:** Accepted, 25 December 2026

## Context
Better Auth ships an HTTP handler exposing many endpoints (disable two-step, update user, password reset). Separately, ADR-0001 planned repository interfaces between use cases and Prisma.

## Decision
1. The handler is not mounted. Server actions call `auth.api` directly. Attempt limits for passwords are therefore ours; code attempts are limited by the library's account lockout.
2. Use cases take a Prisma client and query it. The domain layer stays pure and lint-enforced. Access rules are tested against a real MySQL rather than a stand-in.

## Consequences
Nothing to disable or forget to disable. A mobile app would need its own API. Swapping the database library means editing use cases.
