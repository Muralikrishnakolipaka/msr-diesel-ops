# ADR-0003: Fixed core tables with admin-defined fields

**Status:** Accepted, 25 December 2026 (owner)

## Context
Administrators must shape what is entered, but diesel balances must stay provably correct.
## Decision
Stock, issue lines and assets are real columns. Admin fields are stored as validated JSON on the row, described by `field_definition`. Charts read both through an allow-list.
## Consequences
No new modules without code. JSON fields are not indexed in v1.
## Alternatives considered
Full form builder (entity-attribute-value): more work, weaker integrity. Fixed forms: every new field needs a release.
