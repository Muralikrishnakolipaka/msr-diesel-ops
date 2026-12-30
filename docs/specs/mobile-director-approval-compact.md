# Compact Director approval dashboard

Remove the Draft summary **only** from the Director Approval queue. Retain drafts in Payment History and Payment Entry, including existing Save Draft, edit, approval, and export behavior. Present Pending approval, Hold, Approved, and Clarification in that priority order, showing their existing counts and exact INR amounts. Show all four across on wider screens and in two compact rows on phones.

At phone widths (below 640px), the Director sees the queue count and a compact summary of the selected status, site, dates, and search. The accessible Filters button toggles the existing GET filter form; reset and pagination continue to work. The filter form stays visible on tablets and desktops, and Payment History keeps the original layout. Pending and held requests continue to include older dates in the existing order. Invoice preview, Approve, Hold, and Clarification continue to use the existing individual actions, with four evenly sized touch targets on phones. Hold and Clarification still require remarks, and approval still locks the record.

Presentation only: no changes to roles, approval logic, database schema, queries, stock figures, uploads, notifications or backup configuration.

## Verification

Regression tests verify the four summary cards, ordering, exact INR amounts, draft history, collapsed filter metadata, applied filters and pagination links, and existing decision/invoice controls. After deploying, test opening/closing the filters, applying and clearing them, accessing older pending payments, confirming the four actions and the mandatory remarks, and viewing the desktop dashboard.
