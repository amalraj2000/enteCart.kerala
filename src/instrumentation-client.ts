import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentryOptions";

// Browser errors (only reported when NEXT_PUBLIC_SENTRY_DSN is set; never from the admin panel's users' personal data: see sentryOptions.ts)
Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
