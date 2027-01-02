# ADR-0008: Two-step set-up may be put off for 15 days

**Superseded:** Two-step setup is now optional. Existing enrolled accounts still use their authenticator; password-only users no longer face setup deadlines.

**Status:** Accepted, 25 December 2026 (owner). Changes "required for all users" in ADR-0006.

## Context
People signing in for the first time may not have an authenticator app ready.
## Decision
At first sign-in a person may choose "Skip for 15 days", once. After that, set-up is required before anything else. Completing set-up spends the choice, so an administrator's reset does not grant a new one.
## Consequences
For up to 15 days a password alone opens the account, including an administrator's. The skip is written to the activity log. Sign-in limits still apply.
## Alternatives considered
Keeping set-up mandatory: rejected by the owner. Excluding administrators from the skip: not asked for; a small change if wanted.
