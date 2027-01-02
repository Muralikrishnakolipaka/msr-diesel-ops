# ADR-0014: Payment alerts to phones

**Status:** Accepted, 2 January 2027 (owner).

## Context
A Director saw a payment waiting for approval only by opening the Payments page. The app is installable (ADR-0013), so it can receive Web Push.
## Decision
- Web Push with the `web-push` library, straight to the browser makers' services. No account with a messaging company and no webhook: those services never call us back; a dead device is learnt from the answer to the next message.
- A payment change only marks its notification as due, in the same transaction. The worker sends within about 5 seconds, so a slow or failed alert never blocks a payment. If no device could be reached because the service was busy, it tries each minute for an hour.
- One alert per person, however many payments were submitted together. It says how many are waiting, never a supplier, amount or site, because it shows on a locked screen.
- A device belongs to a sign-in and is deleted with it by the database. Signing out, sign-out everywhere, a reset, a role change and deactivation therefore all stop alerts, with no code to forget.
- The server posts only to an allow-list of push services, since the browser supplies the address.
- Each person turns alerts on for each device.
## Consequences
Delivery is not guaranteed; the list under the bell stays the full record. Alerts end when a sign-in runs out (7 days without opening the app). iPhone and iPad need the app on the Home Screen. Google, Apple, Mozilla or Microsoft see that a message was sent and when, not what it says. One more secret, `PUSH_PRIVATE_KEY`; without it alerts are off.
## Alternatives considered
SMS or WhatsApp: cut in PRD section 6, and charged per message. Firebase SDK: another account and client library for the same delivery. A webhook: nothing would call it.
