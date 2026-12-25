---
name: msr-feature
description: Use when adding or changing any behaviour in MSR Diesel Operations (new screen, rule, field, table or API). Gives the path from PRD to pull request.
---
# Changing this app

1. Find the requirement in `docs/00-prd.md`. If it is not there, or is in section 6, stop and ask the owner; a change to the PRD is its own visible edit.
2. Read `CLAUDE.md` (invariants) and the matching doc: `docs/ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `DESIGN.md`. A decision that changes one needs an ADR in `docs/adr/`.
3. Write `docs/specs/<slice>.md`: acceptance criteria as checkable lines.
4. Branch from `main`. One slice per pull request; never stack pull requests.
5. Build inward out: domain rule with its test, then use case (permission and `AccessScope` checks), then storage, then screen.
6. Schema change: Prisma migration plus `docs/DATABASE.md` in the same pull request. Never edit a merged migration.
7. Run the `msr-verify` skill.
8. Open the pull request with the template. The owner merges; never merge your own.
