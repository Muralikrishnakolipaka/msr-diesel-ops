# Payment alerts to phones

Decision: ADR-0014. Running it: `runbooks/alerts.md`.

- [x] Directors who may approve get one alert for payments submitted together; the submitter gets one for the decision
- [x] No supplier, amount or site in the alert
- [x] Nothing is sent for what was already read or decided, or to someone who lost access
- [x] Any end of the sign-in ends its alerts; a shared browser's alerts follow the newest sign-in
- [x] A dead device is forgotten; a busy service is tried again for an hour; a payment never waits
- [x] Only known push services are posted to
- [x] Notifications from before the update are not sent
- [x] Turn on, receive, open and turn off in a real browser against the production build
- [ ] Received on a real Android phone and an installed iPhone app from the live server
