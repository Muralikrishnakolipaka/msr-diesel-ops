# M3: plant register, import, expiry and custom fields

- [x] Register of machines with type, make, model, registration, chassis, engine, year, owner, site, status, reason
- [x] Insurance, fitness, tax, permit and pollution are real dates; tax can be "lifetime"
- [x] Excel or CSV import with a preview naming every row it cannot read (bad date, repeated or missing serial, unknown site or status) before anything is written
- [x] Importing the same file again adds nothing
- [x] Move between sites with history; mark sold; retire
- [x] Expired and due-within-30-days documents
- [x] Daily entry can pick a machine; the registration and type fill in
- [x] Machine types, statuses and breakdown reasons are lists an administrator can change
- [x] A required field added by an administrator appears on the form and is enforced
- [x] Site-limited users see only their own sites' machines

Decisions: machine types and the report's vehicle types are one list. A row with problems can still be imported, with the unreadable values left empty.
