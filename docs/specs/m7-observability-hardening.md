# M7: Telemetry, rate limits, error handling

**Why:** the owner will connect Grafana later, and wants failures to be visible, explained and hard to abuse.

## Telemetry (OpenTelemetry over OTLP/HTTP)
- [ ] With `OTEL_EXPORTER_OTLP_ENDPOINT` unset, nothing is loaded or sent.
- [ ] With it set, `msr-web` and `msr-worker` send traces, metrics and logs.
- [ ] Traces cover requests, database queries and outbound calls.
- [ ] Metrics cover request duration by route and status, sign-ins, refused attempts, errors, backups and the Node runtime.
- [ ] Log lines carry `trace_id` and `span_id`.
- [ ] No query strings, cookies, headers, passwords or mobile numbers are sent.
- [ ] `docker compose --profile observability up` gives a local Grafana to check against.

## Rate limits
- [ ] nginx answers 429 past a per-address request rate, a stricter one for sign-in and password pages, and a connection cap.
- [ ] Slow or oversized requests are cut off; only the register import may send more than 2 MB.
- [ ] Wrong current passwords on a signed-in session are limited like wrong sign-ins.

## Error handling
- [ ] 404, 413, 429, 500, 502, 503 and 504 each show a plain page or message saying what to do.
- [ ] An unexpected failure shows a reference that matches one log line.
- [ ] Refused downloads answer 403, bad input 400, unexpected failures 500.

## Not covered
Large network floods. nginx on one server cannot absorb them; that needs the hosting provider or a CDN in front.
