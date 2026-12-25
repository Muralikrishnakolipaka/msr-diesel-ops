import type { Instrumentation } from "next";

/** One JSON line per server error. Headers are left out: they carry the session. */
export const onRequestError: Instrumentation.onRequestError = (error, request) => {
  const { message, stack, digest } = error as Error & { digest?: string };
  console.error(JSON.stringify({
    at: new Date().toISOString(), level: "error", requestId: request.headers["x-request-id"],
    method: request.method, path: request.path.split("?")[0], digest, message, stack,
  }));
};
