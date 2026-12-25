# M6: backups

PRD 5.9, ADR-0005.

## Acceptance
- [x] A scheduled backup runs daily at the set time (default 02:00 IST); "Back up now" queues one
- [x] The file is compressed and encrypted to a public key before it leaves the server
- [x] It goes to every enabled destination (S3-compatible, Google Drive) and counts only when read back and matching
- [x] Retention keeps everything from the last 48 hours, and the newest of each of the last 30 days and 12 months by default
- [x] History shows time, size, duration, destination and result
- [x] A warning shows when backups are not set up, the last good one is older than 26 hours, or the last one failed
- [x] Storage secrets are stored encrypted, never shown again, never logged
- [x] A restore drill from an uploaded file reproduces the data (automated, against stand-in storage)

## Decisions
- The encryption public key and the key protecting stored secrets come from the server's environment, not the admin panel: someone who takes over an administrator account cannot redirect encryption to their own key.
- The dump uses the app's database account, which can already read every table. No separate account.
- Sessions and one-time codes are not backed up: after a restore everyone signs in again.
- Storage addresses must be HTTPS and public. A test-only setting relaxes this; production compose never sets it.
- Not verifiable here: a real bucket and a real Google account. The owner runs the drill against both before entering real data.
