# ADR-0015: Correcting payments

**Status:** Accepted, 2 January 2027 (owner). Amends ADR-0011, where an approval was final and an invoice required.

## Decision
- A Director may withdraw an approval, to Hold (decide again later) or Clarification (the person who entered it corrects and resubmits). Remarks are required. The same limits as any decision apply: Director role, access to the site, never their own entry.
- A Director does not edit the amount or supplier directly. Whoever enters a payment and whoever approves it stay different people.
- An invoice is optional. Lists and details say "No invoice", so the Director sees it before approving.
- A test or mistaken payment is removed from the server console, one at a time by its code. It leaves every screen, total and export; the row, invoice and history stay.

## Consequences
An approval no longer proves a payment was never questioned; the history shows both decisions, who and why. Withdrawing an approval does not recover money already paid. Approved totals can fall for past days.

## Alternatives considered
Letting the Director edit an approved payment in place: no second person would check the new amount. A delete button in the app: a way to hide a real payment.
