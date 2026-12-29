# Daily vehicle category, vehicle selection and header

Proposed requirement update for owner review, independent of any previous feature branch.

- Signed-in header subtitle is exactly "Assert Management Group". Company name and logo stay unchanged.
- Each vehicle entry has a required Vehicle Category dropdown: Own or Hire. It starts blank for every new row, even when selecting from the machine register or adding several at once. The user chooses the category each day.
- The Vehicle dropdown starts at "Select vehicle", not "Not a machine". New rows must identify a vehicle from the register or a vehicle type; the Purpose input is removed. Manual registration remains optional. Existing purpose-only rows retain their names and figures and may be preserved during edits; no new purpose-only lines may be entered.
- Category is stored per report line, displayed in the saved/submitted and print views, included in daily Excel and audit/change-request summaries. Save, submit and new change requests refuse missing categories for vehicle rows. Old submitted reports and already-pending approval requests remain readable; old blank categories are never guessed.
- Add only a nullable enum column; no historical records are rewritten. No role, access-control, stock-calculation or backup changes.

## Acceptance
- Create a row: select vehicle, choose Own or Hire, enter HSD; without either selection, Save/Submit must fail (including direct server actions).
- Save two vehicle rows with different categories. Reload, submit, print and download Excel: correct category and original line ids, stock figures unchanged.
- Add a register machine with no type; selection works without a Purpose field and still requires category.
- View a historical purpose-only row and a vehicle row with missing category: data is intact; no Purpose input. When editing a historical report, retain the old purpose-only row and choose a category for vehicle rows.
- Check the header, desktop and mobile vehicle layouts; do not change existing permissions or report workflow.
