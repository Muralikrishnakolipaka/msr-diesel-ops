---
name: msr-code-standards
description: Use when writing or reviewing TypeScript in this repo. Clean code and clean architecture rules as applied here.
---
# Code standards

**Layers** (`docs/ARCHITECTURE.md`): `src/app` (delivery) → `src/features/<name>/application` (use cases) → `domain` (pure rules). `src/infrastructure` implements what use cases ask for.
- `domain` imports nothing from Next, React, Prisma, application or infrastructure (lint enforces it).
- Use cases take plain input and an `AccessScope`, return plain data. No `Request`, cookies or ORM models cross into them.
- Pages and route handlers translate and delegate. No business rule in a component.

**Code**
- Names say intent; one word per idea (`report`, `issueLine`, `site`, `litres`). Domain words come from `msr-daily-report`.
- Small functions that do one thing; guard clauses before the main path; no flag arguments.
- Litres and tonnes: decimals in the database, integer millilitres or grams for arithmetic. Never float sums.
- Comments explain why. No commented-out code.
- Errors say what failed and what to do; never swallow one.
- Validate at the edge with Zod; inside, trust the types.

**Tests** sit beside the code, named as behaviour. Every rule in PRD section 7 has one. No test touches a real cloud account.
