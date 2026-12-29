# Site-specific daily diesel price

New daily reports prefill the existing optional price per litre from the nearest earlier, non-deleted report with a recorded price at that same site (including saved drafts). Show the date and value of the prior price and remind the user to check the actual purchase price. Users can change or clear the suggested amount before saving. A saved report, including one with no price, keeps its recorded amount on reopen. Unsaved local drafts keep what the user typed.

No external fuel price API, schema migration, stock quantity calculation or access policy change. The existing report price and analytics cost estimate use the value explicitly saved by the user. Never rewrite previous prices merely because a new report has a different price.

## Acceptance
- Enter ₹94.50 at site A and ₹96.20 at site B. Their next new reports independently show those prices.
- If there are gaps or earlier reports with no recorded price, use the closest earlier recorded price. Do not use deleted reports or reports after the selected date.
- Change or clear a suggested price and save, reopen, and check it is unchanged. A changed price becomes the next day's suggestion.
- A site with no earlier recorded price starts with a blank optional field.
- Navigate between dates and sites; preserve existing reports and unsaved local drafts.
