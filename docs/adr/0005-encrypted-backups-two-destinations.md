# ADR-0005: Encrypted dumps to S3-compatible storage and Google Drive

**Status:** Accepted, 25 December 2026 (owner chose both destinations at launch)

## Context
The owner wants daily and on-demand backups controlled from the admin panel.
## Decision
The worker runs `mysqldump --single-transaction`, compresses, encrypts to a public key (`age`), uploads to each enabled destination and verifies size and checksum. A "Back up now" press inserts a queued run that the worker picks up. Google Drive uses OAuth with the `drive.file` scope (the app sees only files it created). Restore is a script and runbook.
## Consequences
Losing the private key makes every backup unreadable; it is stored in two places off the server. Up to 24 hours of data can be lost.
## Alternatives considered
Unencrypted uploads: a leaked bucket would expose the business. Drive service account: has no storage of its own outside a Workspace shared drive. Restore button: too easy to destroy live data.
