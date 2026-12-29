# Site manager access, vehicle category and header

Proposed requirement update for owner review.

- A Site manager must have explicitly assigned sites, never the "All sites" option. Existing managers with the old all-sites flag see only their explicit assignments; if none, an administrator must assign a site. Multiple explicitly assigned sites remain supported.
- Scope restrictions apply on the server to home, reports, exports, ledger, machines and analytics. Direct URLs and actions cannot escape the scope.
- A Site manager can enter and update today's draft (subject to entry hours), but cannot edit, remove, submit or request a change to older reports, or change a submitted/verified report. Today's draft may still be sent for office approval outside entry hours. Existing pending requests remain for office review. Admin/office workflows are unchanged.
- Header subtitle reads exactly "Assert Management Group"; company name remains configurable.
- Every vehicle row has a required Vehicle Category dropdown (Own/Hire) with no default selection. Users must choose it each day before saving, submitting or requesting approval. Purpose-only diesel uses do not need a category. Previously stored reports and approval requests remain readable and legacy blank values are not inferred or backfilled. It persists per line, is shown in the saved/submitted and print views, exported in the daily Excel sheet and included in audit/change-request summaries.
- Add a nullable column only; no data is deleted or rewritten. The owner reviews access policy and migration before merging.

## Acceptance
- Add/update a Site manager: All sites unavailable; no explicit selection or a forged all-sites request refused. Sign in with a legacy all-sites manager and verify access fails closed.
- Open an unassigned site's report and export directly: refused. Assigned site appears in home and reports.
- Enter and save today's draft, then submit. Reopen it and yesterday's report: no edit/remove/request/submit controls. Direct mutations refused.
- Save two lines with Own and Hire. Reload, reopen, print and export: values match, line IDs and stock totals remain unchanged. Old rows show blank. Saving or submitting a vehicle row without Own/Hire is refused, including direct server actions.
- Check header and report layout on desktop and phone, light and dark.
