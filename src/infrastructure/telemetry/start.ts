import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-proto";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { RuntimeNodeInstrumentation } from "@opentelemetry/instrumentation-runtime-node";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor, ParentBasedSampler, SamplingDecision, type SpanProcessor } from "@opentelemetry/sdk-trace";
import { PrismaInstrumentation } from "@prisma/instrumentation";
import { redact } from "./redact";
import { seconds } from "./metrics";

/** Changes finished spans before they are exported: strips what must not leave, and times page requests. */
const tidy: SpanProcessor = {
  onStart: () => {},
  onEnd(span) {
    const attributes = span.attributes;
    delete attributes["url.query"];
    for (const [key, value] of Object.entries(attributes)) if (typeof value === "string") attributes[key] = redact(value);
    for (const event of span.events)
      for (const [key, value] of Object.entries(event.attributes ?? {})) if (typeof value === "string") event.attributes![key] = redact(value);
    Object.assign(span, { name: redact(span.name) });
    if (span.status.message) span.status.message = redact(span.status.message);

    if (attributes["next.span_type"] !== "BaseServer.handleRequest") return;
    seconds("http.server.request.duration", span.duration[0] + span.duration[1] / 1e9, {
      "http.request.method": String(attributes["http.method"] ?? ""),
      // The route pattern, never the address asked for, so scanners cannot create endless series.
      "http.route": String(attributes["next.route"] ?? "unmatched"),
      "http.response.status_code": Number(attributes["http.status_code"] ?? 0),
    });
  },
  forceFlush: async () => {},
  shutdown: async () => {},
};

/** The health check runs every few seconds and would bury everything else. */
const allButHealthChecks = new ParentBasedSampler({
  root: {
    shouldSample: (_context, _traceId, _name, _kind, attributes) => ({
      decision: attributes["http.target"] === "/health" ? SamplingDecision.NOT_RECORD : SamplingDecision.RECORD_AND_SAMPLED,
    }),
    toString: () => "AllButHealthChecks",
  },
});

/** Sends traces, metrics and logs over OTLP. Where to and with what headers comes from the standard OTEL_* variables. */
export function startTelemetry(serviceName: string) {
  const sdk = new NodeSDK({
    serviceName,
    sampler: allButHealthChecks,
    spanProcessors: [tidy, new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })],
    metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter() })],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
    instrumentations: [new PrismaInstrumentation(), new UndiciInstrumentation(), new RuntimeNodeInstrumentation()],
  });
  sdk.start();
  return sdk;
}
