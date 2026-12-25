# ADR-0002: MySQL 8.4, site isolation in the application

**Status:** Accepted, 25 December 2026 (owner chose MySQL)

## Context
Data is small. MySQL has no row-level security, which `broadcast-hub` relied on with Postgres.
## Decision
MySQL 8.4 LTS. Site access is enforced by a required `AccessScope` in every repository query, backed by the access test suite. Audit immutability is enforced by table grants.
## Consequences
A query written without the scope would leak across sites; the type system and tests are the only guard.
## Alternatives considered
PostgreSQL (declined by owner). Views per user in MySQL: unmanageable.
