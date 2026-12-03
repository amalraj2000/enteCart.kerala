"use client";
import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Shopping-cart loader for the customer side, for SAVE actions only. Opening pages shows skeleton screens instead (loading.tsx files, components/Skeleton.tsx).
 * Shows itself when a click is taking a while:
 *  • any save/submit request to our API (add to cart, place order, login, cancel…) that is still running after a moment (the chat assistant is excluded: it has its own small spinner).
 * Quick actions never flash it (short delays), the admin panel is left alone, and it removes itself after 15 s at most.
 */
function Inner() {
  const pathname = usePathname();
  const [calls, setCalls] = useState(0);
  const admin = pathname.startsWith("/admin");

  // Save / submit requests (anything that isn't a plain read) to our own API
  useEffect(() => {
    if (admin) return;
    const orig = window.fetch;
    window.fetch = async (input, init) => {
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const path = new URL(url, location.href).pathname;
      if (method === "GET" || !path.startsWith("/api/") || path.startsWith("/api/admin") || path === "/api/chat") return orig(input, init); // the chat shows its own small spinner
      let shown = false, done = false;
      const t = setTimeout(() => { if (!done) { shown = true; setCalls((n) => n + 1); } }, 400);
      try { return await orig(input, init); }
      finally { done = true; clearTimeout(t); if (shown) setCalls((n) => Math.max(0, n - 1)); }
    };
    return () => { window.fetch = orig; };
  }, [admin]);

  if (admin || calls === 0) return null;
  return (
    <div role="status" aria-live="polite" aria-label="Loading" className="fixed inset-0 z-[90] flex cursor-progress items-center justify-center bg-white/70 backdrop-blur-[2px]">
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-xl ring-1 ring-black/5">
        <div className="relative h-14 w-20">
          <span className="absolute left-5 top-0 text-lg animate-[item-drop_1.2s_ease-in_infinite]">🛍️</span>
          <span className="absolute left-9 top-0 text-lg animate-[item-drop_1.2s_ease-in_.4s_infinite]">📦</span>
          <span className="absolute left-12 top-0 text-lg animate-[item-drop_1.2s_ease-in_.8s_infinite]">🥥</span>
          <span className="absolute bottom-0 left-4 text-4xl animate-[cart-bob_.6s_ease-in-out_infinite_alternate]">🛒</span>
        </div>
        <p className="text-sm font-semibold text-brand-700">Just a moment…</p>
      </div>
    </div>
  );
}

export default function ShopLoader() {
  return <Suspense fallback={null}><Inner /></Suspense>;
}
