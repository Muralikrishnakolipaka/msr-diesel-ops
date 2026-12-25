# M2: daily report, stock and checking

- [x] One report per site per date, fields in the order of the paper sheet; the worked example reconciles
- [x] Only a site's first report takes an opening figure; every later opening is the previous closing
- [x] Changing an earlier day carries forward; a change that would leave any day below zero is refused
- [x] Lines are changed by id; removed lines and reports are kept, marked removed
- [x] The start meter is filled from that registration's last closing; a gap or backwards reading is flagged
- [x] Draft, submitted, verified; changes after submit need a reason; changing a verified report needs its own permission and returns it to submitted
- [x] Reports older than 3 days can be entered or changed only with `report.edit_locked`
- [x] A stock adjustment has a reason and its own permission
- [x] History shows who, when, the old and the new value
- [x] The office sees which sites have not submitted and what is waiting to be checked
- [x] Ledger by site and dates; print view; Excel of both, with typed text never read as a formula
- [x] A half-filled form survives a refresh
- [x] Vehicle types are a list an administrator can change

Later: picking from the plant register (M3), custom fields and the lock period as a setting (M4/M5).

Checked by the tests (stock, access, status, history) and a walk-through on a phone-sized screen (enter, refresh, submit, verify, correct, print, Excel).
Not yet checked: printing on paper, and three days entered by a site manager on a real phone.

Decided while building: the site's first report fixes the day its stock starts, so enter the oldest day first. Removing a report keeps it, marked removed.
