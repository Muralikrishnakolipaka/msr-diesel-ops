# Delivery process

Adopted from `broadcast-hub`, trimmed for one developer.

- Private repository. `main` receives changes by pull request only (discipline; the plan may not offer branch protection).
- Branches `feat/`, `fix/`, `chore/`; conventional commits; one slice per pull request.
- The pull request says what changed, how it was verified, and `Touches stock figures, access control or backups: yes|no`. A `yes` is merged by the owner only.
- A short spec in `specs/` before each feature, ending in acceptance criteria you can click through. An ADR in `adr/` for each non-obvious decision; accepted ADRs are superseded, not edited.
- Done means: lint, typecheck, tests, build and audit green; docs updated in the same pull request; anything not verified is stated.

## Tests that carry the weight
1. **Stock suite:** chains stay consistent under create, edit, delete, restore, back-dating and concurrent saves.
2. **Access suite:** every use case tried with the wrong role and the wrong site.
3. **Backup suite:** dump, encrypt, upload to local stand-ins, restore into a throwaway MySQL, compare.

No test calls a real cloud account.
