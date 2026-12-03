import * as Sentry from "@sentry/nextjs";

/**
 * Report an error that the code handles itself (so Next.js would not see it), e.g. a payment that could not be started.
 * Never throws; a no-op when Sentry is not configured. Pass ids only (order id, payment id), never customer details.
 */
export function reportError(err: unknown, where: string, extra: Record<string, string | number | undefined> = {}) {
  try { Sentry.captureException(err instanceof Error ? err : new Error(String(err)), { tags: { where }, extra }); } catch { /* monitoring must never break an order */ }
}
