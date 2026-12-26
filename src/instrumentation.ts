import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.OTEL_EXPORTER_OTLP_ENDPOINT) return;
  const { startTelemetry } = await import("./infrastructure/telemetry/start");
  startTelemetry("msr-web");
}

/** One log line per server error. Headers are left out: they carry the session. */
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  const [{ log }, { count }] = await Promise.all([import("./infrastructure/telemetry/log"), import("./infrastructure/telemetry/metrics")]);
  const { message, stack, digest } = error as Error & { digest?: string };
  log("error", message, {
    requestId: String(request.headers["x-request-id"] ?? "") || undefined,
    method: request.method, path: request.path.split("?")[0], reference: digest, stack,
  });
  count("msr.errors", { source: "request" });
};
