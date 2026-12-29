# 0012 — Shared crusher fuel as one allocation and three meter lines

**Status:** Proposed

A crusher plant's shared diesel quantity is not reliably attributable to its jaw, cone and screen components. Store one named group fuel line and one zero-fuel line for each component, with nullable group name/role fields. Require exactly that structure, with no component registration, same category and shift, and no independent component HSD. This maintains the existing sum-based stock calculation and keeps all existing line history and custom fields intact. The report displays “Shared” rather than implying that a component independently consumes zero litres; exports leave component HSD blank. Component hours are excluded from fuel-rate denominators.

Use a stable, normalized group name plus role as the meter identity, scoped by site. The migration widens meterKey and adds nullable metadata for manual vehicle name and crusher groups; it does not backfill historic lines or change the stock formulas. A group must use the same name on subsequent reports to preserve reading continuity.
