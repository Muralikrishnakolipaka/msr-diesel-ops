# ADR-0009: nginx with certbot in front of the app

**Status:** accepted, 25 December 2026. Replaces the Caddy proxy set up in M5.

**Decision.** nginx terminates HTTPS. certbot gets and renews the Let's Encrypt certificate. openssl makes a
temporary self-signed certificate so nginx can start before the first one is issued.

**Why.** The owner asked for nginx with openssl and certbot.

**Cost.** Three small files and one command that Caddy did by itself: `deploy/issue-certificate.sh`, run
once per server. Renewal is automatic afterwards.
