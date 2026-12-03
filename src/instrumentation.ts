import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("../sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("../sentry.edge.config");
}

/** Every unhandled error in a page, route handler or server action is reported (when a Sentry DSN is configured). */
export const onRequestError = Sentry.captureRequestError;
