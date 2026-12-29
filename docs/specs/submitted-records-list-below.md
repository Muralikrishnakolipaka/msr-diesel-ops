# Daily report: saved vehicle records below the entry form

PRD 5.3–5.3a. Keep one report per site and date; only change its display.

Acceptance:
- After Save, the editable form stays above a read-only list of the saved vehicle rows, clearly labeled "Saved vehicle entries".
- After Save and submit, keep the existing collapsed "Change this report" / "Request a change" panel above the visible "Submitted vehicle entries" list. The list includes the same rows and stock figures, without needing to open the panel or refresh manually.
- The list appears once for submitted and verified reports, including for a read-only user and when a change request is pending.
- The list uses the report from the server, not the unsaved form draft. An unentered date shows no saved records. No change to permissions, stock, persistence, print, exports, or database schema.
- Check the existing layout at phone and desktop widths and reopen the date to confirm the same rows remain visible.
