# ADR-0006: Mobile number sign-in with authenticator-app second step

**Status:** Accepted, 25 December 2026 (owner: mobile and password, admin resets, no SMTP, simple 2FA)

## Context
Site staff have phones, not necessarily email. There is no email or SMS service.
## Decision
Sign-in name is the mobile number. The second step is TOTP with backup codes, required for all users, with a 30-day trusted device. Administrators reset passwords and second steps. The first administrator is created by a command on the server.
## Consequences
No running cost and no messaging provider. Numbers are unverified. If the only administrator loses their phone and backup codes, a server command is needed.
## Alternatives considered
SMS or WhatsApp codes: cost, provider set-up and delivery failures. PIN as second factor: not a second factor.
