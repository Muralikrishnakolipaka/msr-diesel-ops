import { logs, SeverityNumber, trace } from "@opentelemetry/api";
import { redact } from "./redact";

type Fields = Record<string, string | number | boolean | undefined>;

const SEVERITY = { info: SeverityNumber.INFO, warn: SeverityNumber.WARN, error: SeverityNumber.ERROR };

/** One JSON line on stdout, and the same record over OpenTelemetry when it is switched on. */
export function log(level: keyof typeof SEVERITY, message: string, fields: Fields = {}) {
  const clean: Fields = {};
  for (const [name, value] of Object.entries(fields)) clean[name] = typeof value === "string" ? redact(value) : value;
  const body = redact(message);
  const span = trace.getActiveSpan()?.spanContext();
  console[level === "info" ? "log" : level](
    JSON.stringify({ at: new Date().toISOString(), level, message: body, trace_id: span?.traceId, span_id: span?.spanId, ...clean }),
  );
  logs.getLogger("msr").emit({ severityNumber: SEVERITY[level], severityText: level.toUpperCase(), body, attributes: clean });
}
