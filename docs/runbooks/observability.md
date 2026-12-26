# Telemetry and Grafana

The app sends traces, metrics and logs with OpenTelemetry (OTLP over HTTP). It is off until an endpoint is set.

## Connect Grafana Cloud
1. In Grafana Cloud, open your stack, choose **OpenTelemetry**, and create a token. It shows the endpoint and headers.
2. Add them to `.env.production` on the server (`.env` on your computer). Keep the token out of git and chat.
   ```
   OTEL_EXPORTER_OTLP_ENDPOINT=https://otlp-gateway-<zone>.grafana.net/otlp
   OTEL_EXPORTER_OTLP_HEADERS=Authorization=Basic%20<value from Grafana>
   OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=production
   ```
3. Run `./scripts/deploy.sh` (on your computer, `./scripts/dev.sh`).

A self-hosted Grafana stack works the same way: point the endpoint at its collector, for example `http://collector:4318`.
No collector is bundled, to keep a small machine free.

## What arrives
Services are `msr-web` and `msr-worker`.

| Signal | Content |
|---|---|
| Traces | Each page request and action, database queries (without values), outbound calls, backup runs |
| `http.server.request.duration` | Seconds, by method, route and status |
| `msr.sign_in` | By result: `succeeded`, `failed`, `locked` |
| `msr.errors` | Unexpected failures, by source: `request`, `action` |
| `msr.backup.runs`, `msr.backup.duration` | By status |
| `nodejs.*`, `v8js.*` | Memory, event loop and garbage collection |
| Logs | Errors and backup results, with `trace_id` |

Metrics leave every 60 seconds. Health checks are not traced.

## Worth an alert
- `msr.errors` above zero.
- Many `msr.sign_in` with `locked` in a few minutes.
- No `msr.backup.runs` with `succeeded` for a day.
- The 95th percentile of `http.server.request.duration` above 2 seconds.
- Nothing at all arriving: the server or the app is down.

## Not sent by the app
nginx access logs, including every 429, are container output. To see them in Grafana, run Grafana Alloy on the
server and let it read Docker's logs.

## What is kept out
Query strings, mobile numbers, headers, cookies and query values are removed or never collected. Error messages
and names of machines or sites can still appear in errors, so treat the Grafana stack as private.
