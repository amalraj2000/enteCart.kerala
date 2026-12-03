"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "./Providers";
import { toast } from "./Toaster";
import Img from "./Img";
import { discountPct, inr } from "@/lib/types";
import { track } from "@/lib/track";
import type { ReelProduct } from "@/lib/catalog";

/** One video. Only the reel on screen plays; the others stay paused (and YouTube / Vimeo players are not even loaded), so phones stay fast. */
function ReelVideo({ reel, active, muted }: { reel: ReelProduct; active: boolean; muted: boolean }) {
  const file = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const v = reel.video;

  const post = useCallback((func: "pauseVideo" | "playVideo" | "mute" | "unMute") => {
    const vimeo = { pauseVideo: { method: "pause" }, playVideo: { method: "play" }, mute: { method: "setVolume", value: 0 }, unMute: { method: "setVolume", value: 1 } }[func];
    frame.current?.contentWindow?.postMessage(JSON.stringify(v.kind === "vimeo" ? vimeo : { event: "command", func, args: [] }), "*");
  }, [v.kind]);

  useEffect(() => { // play / pause the file video
    const el = file.current;
    if (!el) return;
    if (active && !paused) { el.muted = muted; el.play().catch(() => {}); } else el.pause();
  }, [active, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (file.current) file.current.muted = muted; else if (active) post(muted ? "mute" : "unMute"); }, [muted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) { setPaused(false); if (file.current) file.current.currentTime = 0; } }, [active]); // a reel starts from the beginning each time you come back to it
  useEffect(() => { if (v.kind !== "file" && active) post(paused ? "pauseVideo" : "playVideo"); }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="absolute inset-0 bg-black">
      {reel.image_url && <Img src={reel.image_url} alt="" sizes="430px" className="absolute inset-0 h-full w-full object-cover opacity-40 blur-sm" />}
      {v.kind === "file" ? (
        <video ref={file} src={v.embed} loop playsInline muted preload={active ? "auto" : "metadata"} className="absolute inset-0 h-full w-full object-contain"
          onTimeUpdate={(e) => { const el = e.currentTarget; if (bar.current && el.duration) bar.current.style.width = `${(el.currentTime / el.duration) * 100}%`; }} />
      ) : active ? (
        <iframe ref={frame} src={v.embed} title={`${reel.title} video`} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin"
          className="pointer-events-none absolute inset-0 h-full w-full origin-center scale-[1.22] border-0" />
      ) : null}
      <button type="button" aria-label={paused ? "Play video" : "Pause video"} onClick={() => setPaused((p) => !p)} className="absolute inset-0 z-10 flex items-center justify-center">
        {paused && <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-3xl text-white">▶</span>}
      </button>
      {v.kind === "file" && <div className="absolute inset-x-0 bottom-0 z-10 h-1 bg-white/20"><div ref={bar} className="h-full w-0 bg-white" /></div>}
    </div>
  );
}

/** Bottom sheet: choose a size (when the product has sizes) and a quantity, then add to cart or buy now. */
function BuySheet({ reel, mode, onClose }: { reel: ReelProduct; mode: "cart" | "buy"; onClose: () => void }) {
  const { addToCart, buyNow, user, openAuth, cart } = useApp();
  const router = useRouter();
  const sizes = reel.sizes.split(",").map((s) => s.trim()).filter(Boolean);
  const [size, setSize] = useState(sizes[0] || "");
  const [qty, setQty] = useState(1);
  const [stock, setStock] = useState(reel.stock);
  useEffect(() => { // live stock, as on the product page
    fetch(`/api/stock?ids=${reel.id}`).then((r) => r.json()).then((d) => { const n = d?.stock?.[String(reel.id)]; if (typeof n === "number") setStock(n); }).catch(() => {});
  }, [reel.id]);
  const inCart = cart.filter((x) => x.id === reel.id).reduce((s, x) => s + x.qty, 0);
  const room = Math.max(0, stock - inCart);
  const item = { id: reel.id, pid: reel.public_id, title: reel.title, price: reel.price, image_url: reel.image_url, size, qty, stock, original_price: reel.original_price || 0 };
  const max = mode === "buy" ? stock : room;

  const confirm = () => {
    if (mode === "cart") {
      const r = addToCart(item);
      if (r.added === 0) return toast.error(`You already have all ${r.stock} available in your cart`);
      toast.success(r.capped ? `Added ${r.added}: only ${r.stock} in stock` : `${reel.title} added to cart`);
      track("add_to_cart", { items: [{ id: reel.id, title: reel.title, price: reel.price, qty: r.added, size }] });
      return onClose();
    }
    const go = () => { buyNow(item); router.push("/checkout?buynow=1"); };
    user ? go() : openAuth(go);
  };

  return (
    <div className="absolute inset-0 z-40 flex items-end bg-black/50" onClick={onClose}>
      <div className="ek-sheet w-full rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-gray-900" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={mode === "buy" ? "Buy now" : "Add to cart"}>
        <div className="flex items-center gap-3">
          {reel.image_url ? <Img src={reel.image_url} alt="" sizes="64px" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <span className="h-16 w-16 shrink-0 rounded-lg bg-gray-100" />}
          <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold">{reel.title}</p><p className="font-bold text-brand-700">{inr(reel.price)}</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-gray-500 hover:bg-gray-100">✕</button>
        </div>
        {sizes.length > 0 && (
          <div className="mt-4"><p className="mb-2 text-sm font-semibold">Size</p>
            <div className="flex flex-wrap gap-2">{sizes.map((s) => <button key={s} onClick={() => setSize(s)} className={`min-h-10 rounded-lg border px-4 py-1.5 text-sm ${size === s ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-gray-300"}`}>{s}</button>)}</div></div>
        )}
        <div className="mt-4 flex items-center gap-3">
          <span className="text-sm font-semibold">Qty</span>
          <button className="btn border !min-w-11 !px-0" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Decrease quantity">−</button>
          <span className="w-6 text-center">{qty}</span>
          <button className="btn border !min-w-11 !px-0" onClick={() => setQty(Math.min(Math.max(1, max), qty + 1))} aria-label="Increase quantity">+</button>
          <span className={`ml-auto text-xs font-medium ${stock <= 0 ? "text-red-600" : stock < 10 ? "text-amber-600" : "text-gray-500"}`}>{stock <= 0 ? "Out of stock" : stock < 10 ? `Only ${stock} left` : "In stock"}</span>
        </div>
        <button className="btn-primary mt-4 w-full" disabled={max <= 0 || qty > max} onClick={confirm}>
          {stock <= 0 ? "Out of stock" : mode === "cart" ? (room === 0 ? "All in your cart" : `Add to Cart · ${inr(reel.price * qty)}`) : `Buy Now · ${inr(reel.price * qty)}`}
        </button>
      </div>
    </div>
  );
}

const Icon = ({ d, fill = false }: { d: string; fill?: boolean }) => <svg viewBox="0 0 24 24" className="h-6 w-6" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const HEART = "M12 21s-7.5-4.6-9.6-9.3C.9 8.3 2.8 5 6.2 5c2 0 3.2 1 3.8 2 .6-1 1.8-2 3.8-2 3.4 0 5.3 3.3 3.8 6.7C19.5 16.4 12 21 12 21z";

/**
 * Reels: a full-screen feed of product videos. Swipe up / down (or use the arrow keys) for the next one; tap to pause; order straight from the video.
 * Phone: edge-to-edge. Computer: a phone-shaped column in the middle with up / down buttons.
 */
export default function ReelsFeed({ reels, startId }: { reels: ReelProduct[]; startId?: string }) {
  const router = useRouter();
  const { wishlist, toggleWish, cartCount } = useApp();
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => Math.max(0, reels.findIndex((r) => r.public_id === startId)));
  const [muted, setMuted] = useState(true); // browsers only allow sound after a tap, so reels start muted
  const [sheet, setSheet] = useState<{ reel: ReelProduct; mode: "cart" | "buy" } | null>(null);

  useEffect(() => { const el = list.current; if (el) el.scrollTop = active * el.clientHeight; }, []); // eslint-disable-line react-hooks/exhaustive-deps — open at the chosen reel
  useEffect(() => { // tell the server to get the first few videos ready (it keeps recent ones in memory), so swiping to them starts at once
    reels.slice(Math.max(0, active - 1), active + 4).forEach((r) => { if (r.video.kind === "file" && r.video.embed.startsWith("/api/videos/")) fetch(r.video.embed, { headers: { Range: "bytes=0-1" } }).catch(() => {}); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // which reel is on screen
    const el = list.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i)); }, { root: el, threshold: 0.6 });
    el.querySelectorAll("[data-i]").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [reels.length]);
  const go = useCallback((d: number) => { const el = list.current; if (el) el.scrollBy({ top: d * el.clientHeight, behavior: "smooth" }); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (sheet) return;
      if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, sheet]);
  useEffect(() => { // the page behind must not scroll
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const back = () => (history.length > 1 ? router.back() : router.push("/"));
  const share = async (r: ReelProduct) => {
    const url = `${location.origin}/product/${r.public_id}`;
    try { if (navigator.share) await navigator.share({ title: r.title, text: `${r.title} · ${inr(r.price)} on enteCart.kerala`, url }); else { await navigator.clipboard.writeText(url); toast.success("Link copied"); } } catch { /* cancelled */ }
  };

  if (!reels.length) return (
    <div className="fixed inset-0 z-[45] flex flex-col items-center justify-center gap-3 bg-black p-6 text-center text-white">
      <p className="text-lg font-semibold">No videos yet</p><p className="max-w-xs text-sm text-white/70">Product videos will show up here. Check back soon.</p>
      <Link href="/" className="btn-primary">Back to shop</Link>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[45] bg-black" role="region" aria-label="Product reels">
      <div className="relative mx-auto h-full max-w-[440px]">
        <div ref={list} className="h-full snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {reels.map((r, i) => {
            const off = discountPct(r.price, r.original_price);
            const out = r.stock <= 0;
            const liked = wishlist.includes(r.id);
            return (
              <section key={r.id} data-i={i} className="relative h-full w-full snap-start snap-always overflow-hidden" aria-label={r.title}>
                {Math.abs(i - active) <= 1 ? <ReelVideo reel={r} active={i === active} muted={muted} /> : <div className="absolute inset-0 bg-black" />}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-2/5 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
                {/* right-hand buttons */}
                <div className="absolute bottom-[calc(7.5rem+env(safe-area-inset-bottom))] right-2 z-30 flex flex-col items-center gap-4 text-white">
                  <button type="button" onClick={() => toggleWish(r.id)} aria-pressed={liked} aria-label={liked ? "Remove from wishlist" : "Add to wishlist"} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 active:scale-90"><span className={liked ? "text-red-500" : ""}><Icon d={HEART} fill={liked} /></span></button>
                  <button type="button" onClick={() => share(r)} aria-label="Share" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 active:scale-90"><Icon d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" /></button>
                  <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn sound on" : "Turn sound off"} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 active:scale-90"><Icon d={muted ? "M11 5 6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" : "M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"} /></button>
                </div>
                {/* product + order buttons */}
                <div className="absolute inset-x-0 bottom-0 z-30 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pr-16 text-white">
                  <Link href={`/product/${r.public_id}`} className="block">
                    <p className="line-clamp-2 text-[15px] font-semibold leading-snug drop-shadow">{r.title}</p>
                    <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-xl font-extrabold">{inr(r.price)}</span>
                      {off > 0 && <><span className="text-sm text-white/60 line-through">{inr(Number(r.original_price))}</span><span className="rounded-full bg-green-500 px-2 py-0.5 text-xs font-bold">{off}% off</span></>}
                      {out ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold">Out of stock</span> : r.stock <= 5 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold">Only {r.stock} left</span>}
                    </p>
                  </Link>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={out} onClick={() => setSheet({ reel: r, mode: "cart" })} className="min-h-11 flex-1 rounded-xl border border-white/80 bg-black/30 text-sm font-bold backdrop-blur active:scale-95 disabled:opacity-50">Add to Cart</button>
                    <button type="button" disabled={out} onClick={() => setSheet({ reel: r, mode: "buy" })} className="min-h-11 flex-1 rounded-xl bg-brand-600 text-sm font-bold active:scale-95 disabled:opacity-50">Buy Now</button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* top bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white">
          <button type="button" onClick={back} aria-label="Back" className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/40 active:scale-90"><Icon d="M15 18l-6-6 6-6" /></button>
          <p className="rounded-full bg-black/40 px-3 py-1 text-sm font-semibold">Reels</p>
          <Link href="/cart" aria-label={`Cart (${cartCount})`} className="pointer-events-auto relative flex h-10 w-10 items-center justify-center rounded-full bg-black/40 active:scale-90">
            <Icon d="M6 7h12l1 13H5L6 7zm3 0a3 3 0 0 1 6 0" />
            {cartCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold">{cartCount}</span>}
          </Link>
        </div>
        {sheet && <BuySheet reel={sheet.reel} mode={sheet.mode} onClose={() => setSheet(null)} />}
      </div>
      {/* computers: up / down buttons beside the column */}
      {reels.length > 1 && (
        <div className="absolute right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-3 md:flex">
          <button type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Previous reel" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-30"><Icon d="M18 15l-6-6-6 6" /></button>
          <button type="button" onClick={() => go(1)} disabled={active === reels.length - 1} aria-label="Next reel" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-30"><Icon d="M6 9l6 6 6-6" /></button>
        </div>
      )}
    </div>
  );
}
