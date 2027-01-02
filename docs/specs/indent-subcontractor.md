# Indent subcontractor (owner request, 2 January 2027)

- [ ] Each new material request has a required Subcontractor dropdown immediately after Site.
- [ ] The options and their stored values are reused from Payments: SMR, Rocktec, Balaji, N/A (direct MSR). No other values accepted server-side.
- [ ] Records, previous confirmed purchase history and both download formats display the same labels.
- [ ] Existing material requests remain unchanged: a null subcontractor is displayed as Not set, never assumed to be MSR.
- [ ] Existing duplicate detection and access checks remain intact. An identical ID retry with a different contractor is rejected rather than silently rewriting the request.
- [ ] Purchase confirmation changes only purchase fields. Multi-item entry and mobile layouts retain the selected value.
