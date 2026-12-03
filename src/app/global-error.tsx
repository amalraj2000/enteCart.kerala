"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last-resort screen when the whole page crashes. The error is reported to Sentry (if configured). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, textAlign: "center", padding: 24 }}>
        <div>
          <h1 style={{ fontSize: 22 }}>Something went wrong</h1>
          <p style={{ color: "#555" }}>Sorry about that. Please try again.</p>
          <button onClick={reset} style={{ marginTop: 12, padding: "10px 20px", borderRadius: 8, border: 0, background: "#16a34a", color: "#fff", fontSize: 16 }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
