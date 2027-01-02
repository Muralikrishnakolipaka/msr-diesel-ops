# Activity log as proof

Decision: ADR-0016. Administrators see the log unless the permission is given to others.

- [x] Entries are linked within seconds; changed, deleted and out-of-order ones are found
- [x] A fingerprint noted earlier shows a rebuilt or cut log
- [x] The application account cannot change entries or links
- [x] Address and device on every change made in the app; none for console and worker entries
- [x] Signing out is recorded
- [x] Old and new values for lists, custom fields, charts, dashboards and backup destinations; never a secret
- [x] Names instead of internal numbers, with links to payments, reports and machines
- [x] Search by payment code, supplier, vehicle or person, within the viewer's sites
- [x] Excel and PDF download of what the filters show, up to 5,000 entries, itself recorded
- [x] Purging old entries leaves a log that still checks clean
