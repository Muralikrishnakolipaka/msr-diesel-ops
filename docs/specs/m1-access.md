# M1: sign-in, roles and sites

- [x] Setup creates no account; the first administrator is made with `scripts/admin.sh create`
- [x] Two-step set-up is required before any signed-in page; backup codes are shown once
- [x] Signing in again gives no session until the code is entered
- [x] An administrator adds a site and a site manager; the manager sees only that site
- [x] A role without permission is refused by the server, not only missing the link
- [x] Password reset, two-step reset and deactivation end sessions and trusted phones
- [x] The last active administrator cannot be removed or demoted
- [x] Five wrong passwords lock that mobile number for 15 minutes
- [x] The application database account cannot change the activity log

Not yet: activity-log screen (M5), limit per IP address (M5), production images (M5).
