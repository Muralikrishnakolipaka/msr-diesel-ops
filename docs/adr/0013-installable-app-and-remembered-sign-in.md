# ADR-0013: Installable app and remembered sign-in

**Status:** Accepted, 31 December 2026 (owner). Changes the fixed 12-hour session.

## Context
Everyone was signed out 12 hours after signing in, even while working, so people typed their password daily. The owner asked for an installable app and for sign-in to be remembered.
## Decision
- "Keep me signed in on this device", off by default: ends after 7 days without use, and after 90 days in all. The owner chose 7 days over the 30 proposed. Without it, 12 hours in a cookie that goes with the browser.
- The database holds the expiry and use moves it on, at most once an hour. The cookie lives 90 days but decides nothing. Pages cannot write cookies in Next.js, so a sliding cookie would fall behind.
- Replacing a session (new password, two-step set-up) never lengthens a short one.
- Passwords are left to the device's password manager.
- The website is installable. Its service worker stores one no-connection page and never a signed-in page.
## Consequences
Someone holding an unlocked, remembered phone can open the app, approvals included, until it is signed out. "Sign out of all devices" and the administrator's resets end that at once. No schema change. Sessions open at the time of the update keep their 12 hours.
## Alternatives considered
Offline entry: cut in PRD section 6, and it would leave company data on phones. Storing the password in the app: unsafe. App-store apps: a second product to maintain.
