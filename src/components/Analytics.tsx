"use client";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { track, type TrackItem } from "@/lib/track";

const GA = process.env.NEXT_PUBLIC_GA_ID || "";
const PIXEL = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";
// Ids go into inline scripts, so only plain ids are accepted (a wrong value in the environment can never inject code).
const GA_OK = /^G-[A-Z0-9]{4,20}$/.test(GA) ? GA : "";
const PIXEL_OK = /^\d{8,20}$/.test(PIXEL) ? PIXEL : "";

/** Page views on every route change (the shop is a single-page app, so the tags' automatic page view is not enough). */
function PageViews() {
  const path = usePathname();
  const sp = useSearchParams();
  const q = sp.get("q") || "";
  useEffect(() => {
    if (path.startsWith("/admin")) return;
    window.gtag?.("event", "page_view", { page_path: path + (sp.toString() ? `?${sp.toString()}` : ""), page_location: location.href, page_title: document.title });
    window.fbq?.("track", "PageView");
  }, [path, sp]);
  useEffect(() => { if (q && path === "/") track("search", { query: q.slice(0, 100) }); }, [q, path]);
  return null;
}

/** Loads Google Analytics 4 and/or the Meta Pixel when their ids are set in the environment. Skipped entirely in the admin panel. */
export default function Analytics() {
  const path = usePathname();
  if ((!GA_OK && !PIXEL_OK) || path.startsWith("/admin")) return null;
  return (
    <>
      {GA_OK && (<>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_OK}`} strategy="afterInteractive" />
        <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config','${GA_OK}',{send_page_view:false});`}</Script>
      </>)}
      {PIXEL_OK && (
        <Script id="meta-pixel" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${PIXEL_OK}');`}</Script>
      )}
      <Suspense><PageViews /></Suspense>
    </>
  );
}

/** Fires one event when it appears (product page view, completed purchase). `once` remembers an id so a refresh does not count twice. */
export function TrackOnce({ ev, items, value, orderId, once }: { ev: "view_item" | "purchase"; items: TrackItem[]; value?: number; orderId?: string; once?: string }) {
  useEffect(() => {
    if (once) { try { if (localStorage.getItem(once)) return; localStorage.setItem(once, "1"); } catch { /* private mode: count it */ } }
    // the tags load after the page, so give them a moment
    const t = setTimeout(() => track(ev, { items, value, orderId }), 1200);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
