# ADR-0010: OpenTelemetry over OTLP, and rate limits in nginx

**Status:** accepted, 26 December 2026.

**Decision.** The app and the worker export traces, metrics and logs over OTLP/HTTP, off unless an endpoint is
configured. No collector or Grafana is part of the deployment. Request rates are limited in nginx; guessing limits
for passwords and codes stay in the app.

**Why.** The owner will connect Grafana later; OTLP works with Grafana Cloud or a self-hosted stack without code
changes. A bundled stack would cost more memory than the app itself. nginx refuses excess requests before they
reach Node or the database.

**Cost.** The limits are per address, so one office shares one budget, and they cannot absorb a large network flood.
That needs the hosting provider's protection or a CDN in front.
