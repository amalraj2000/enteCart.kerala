import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Error monitoring settings shared by the browser, server and edge. Sentry is ON only when a DSN is set (SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN),
 * so local development and shops without an account are unaffected.
 * Privacy: no cookies, headers, IP addresses or user details are ever sent: only the error, the page and the stack trace.
 */
export function scrub(event: ErrorEvent): ErrorEvent | null {
  if (event.request) { delete event.request.cookies; delete event.request.headers; delete event.request.data; delete event.request.query_string; }
  delete event.user;
  return event;
}

export const sentryOptions = (dsn: string | undefined) => ({
  dsn,
  enabled: !!dsn,
  environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
  sendDefaultPii: false,
  tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0), // performance traces cost quota; off unless asked for
  ignoreErrors: ["ResizeObserver loop", "Non-Error promise rejection captured", "Failed to fetch", "NetworkError", "Load failed", "AbortError"],
  beforeSend: scrub,
});
