"use client";
/**
 * Shop events for Google Analytics 4 and the Meta Pixel. Does nothing unless the owner has set NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_META_PIXEL_ID,
 * and never runs inside the admin panel. Only product ids, names, prices and counts are sent: no names, phones, addresses or emails.
 */
export type TrackItem = { id: number | string; title: string; price: number; qty?: number; size?: string; category?: string };
type Ev = "view_item" | "add_to_cart" | "begin_checkout" | "purchase" | "search";

declare global { interface Window { gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void } }

export const analyticsOn = () => !!(process.env.NEXT_PUBLIC_GA_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID);

export function track(ev: Ev, d: { items?: TrackItem[]; value?: number; orderId?: string; query?: string } = {}) {
  if (typeof window === "undefined" || location.pathname.startsWith("/admin")) return;
  try {
    const items = d.items || [];
    const value = d.value ?? items.reduce((s, i) => s + i.price * (i.qty || 1), 0);
    window.gtag?.("event", ev === "search" ? "search" : ev, {
      currency: "INR", value, transaction_id: d.orderId, search_term: d.query,
      items: items.map((i) => ({ item_id: String(i.id), item_name: i.title, price: i.price, quantity: i.qty || 1, item_variant: i.size || undefined, item_category: i.category })),
    });
    const meta = { content_ids: items.map((i) => String(i.id)), content_type: "product", currency: "INR", value };
    if (ev === "view_item") window.fbq?.("track", "ViewContent", { ...meta, content_name: items[0]?.title });
    else if (ev === "add_to_cart") window.fbq?.("track", "AddToCart", { ...meta, content_name: items[0]?.title });
    else if (ev === "begin_checkout") window.fbq?.("track", "InitiateCheckout", { ...meta, num_items: items.reduce((s, i) => s + (i.qty || 1), 0) });
    else if (ev === "purchase") window.fbq?.("track", "Purchase", { ...meta, num_items: items.reduce((s, i) => s + (i.qty || 1), 0) });
    else if (ev === "search") window.fbq?.("track", "Search", { search_string: d.query });
  } catch { /* tracking must never break the shop */ }
}
