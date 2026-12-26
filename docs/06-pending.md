# Pending

As of 25 December 2026. Tick or delete a line when it is done.

## Needed from the owner
- [ ] A server, a domain (with its A record) and an email address for certificate warnings
- [ ] An S3-compatible bucket and/or a Google sign-in client for backups
- [ ] A sample of the daily diesel Excel the office keeps, to build the history import
- [ ] Paper sheet: where the start reading is missing, is "18.0" the hours worked?
- [ ] Paper sheet: are tipper readings km or hours?

## To do, in order
- [x] **Commit the Backups screen** (`src/app/(app)/backups/`). The `backups/` line in `.gitignore` kept it out of the repository, so a server built from git has no Backups page
- [ ] Connect Grafana and add alerts (`runbooks/observability.md`)
- [ ] Turn on the hosting provider's DDoS protection, or put a CDN in front
- [ ] Deploy to the server and issue the Let's Encrypt certificate (README)
- [ ] Set up backups and restore one (`runbooks/backups.md`). No real data before this
- [ ] Load the machine register into the live system (README). Tried on a developer machine: 241 machines
- [ ] Correct the register rows the import flags (missing serial or registration number, unreadable tax date, no type)
- [ ] Build the import of past daily diesel entries
- [ ] Independent security review before real use (an automated review on 25 December found no high or medium issues)
- [ ] Measure the performance targets on the server (`00-prd.md`, `runbooks/load-check.md`)
- [ ] Walk the redesigned screens on a real phone and tablet

## Later: GPS and IoT tracking
Shown on the landing page as planned, not built. Each needs hardware on site and a decision on the vendor before any design.
- [ ] GPS position and route per vehicle, with an alert on leaving the site
- [ ] Distance and running hours from the tracker, compared with the daily report
- [ ] Tank level sensor, compared with the calculated balance
- [ ] Flow meter at the pump or bowser, recording litres per machine
- [ ] Alert on a sudden fuel drop while nothing is issued
