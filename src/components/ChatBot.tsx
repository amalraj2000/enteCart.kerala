"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Img from "./Img";
import { inr } from "@/lib/types";

type Product = { id: number; public_id: string | null; title: string; price: number; image: string; out: boolean };
type Reply = { text: string; links?: { label: string; href: string }[]; products?: Product[]; quick?: string[] };
type Msg = { from: "me" | "bot"; text: string; reply?: Reply; fresh?: boolean }; // fresh = arrived in this visit: only these animate in
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIN_THINK = 550; // the trolley shows at least this long, so a fast reply never flickers

const START: Msg = { from: "bot", text: "Hi! I'm the enteCart assistant. Ask me for a product (like “cotton saree under 500”), or about your orders, delivery and payment.", reply: { text: "", quick: ["My orders", "Browse categories", "New arrivals", "Delivery info", "Contact us"] } };
const KEY = "ek_chat_v1";

/**
 * Floating shop assistant (rule-based and free: see lib/chatbot.ts). Not shown in the admin panel.
 * Phone behaviour: full-height sheet that follows the on-screen keyboard (visualViewport), page behind does not scroll, the Back button closes the
 * chat instead of leaving the page, swipe the header down to close, the conversation survives page changes and reloads (this tab only).
 */
export default function ChatBot() {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([START]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [vv, setVv] = useState<{ h: number; top: number; kb: boolean } | null>(null); // phone only: the visible area above the keyboard
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pushed = useRef(false);   // did opening add a history entry (so Back can close it)?
  const swipe = useRef<number | null>(null);
  const inner = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);    // is the reader at the bottom? Only then do new messages scroll the view (never yanks you away from older ones)

  // restore / save the conversation (this tab only; cleared when the tab closes)
  useEffect(() => { try { const m = JSON.parse(sessionStorage.getItem(KEY) || "null"); if (Array.isArray(m) && m.length) setMsgs(m.map((x: Msg) => ({ ...x, fresh: false }))); } catch { /* start fresh */ } }, []);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30).map(({ fresh: _f, ...m }) => m))); } catch { /* private mode */ } }, [msgs]);

  const toBottom = useCallback((smooth = true) => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  }, []);
  useEffect(() => { // a new message: follow it if the reader is at the bottom (their own message always)
    if (open && (pinned.current || msgs[msgs.length - 1]?.from === "me")) { pinned.current = true; toBottom(); }
  }, [msgs, busy, open, toBottom]);
  useEffect(() => { // product photos load after the text: keep the view glued to the bottom while the content grows
    if (!open || !inner.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { if (pinned.current) toBottom(false); });
    ro.observe(inner.current);
    return () => ro.disconnect();
  }, [open, toBottom]);

  // open: lock the page behind, follow the keyboard, let the Back button close the chat
  useEffect(() => {
    if (!open) return;
    const phone = matchMedia("(max-width: 639px)");
    const prevOverflow = document.body.style.overflow;
    if (phone.matches) document.body.style.overflow = "hidden";
    const v = window.visualViewport;
    const sync = () => { if (v && phone.matches) { setVv({ h: Math.round(v.height), top: Math.round(v.offsetTop), kb: window.innerHeight - v.height > 120 }); setTimeout(() => toBottom(false), 30); } else setVv(null); };
    sync();
    pinned.current = true; requestAnimationFrame(() => toBottom(false)); // opening: start at the latest message
    v?.addEventListener("resize", sync); v?.addEventListener("scroll", sync);
    const onPop = () => { pushed.current = false; setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    history.pushState(null, "", location.href); pushed.current = true;
    window.addEventListener("popstate", onPop); window.addEventListener("keydown", onKey);
    const t = setTimeout(() => { if (!phone.matches) input.current?.focus(); }, 80); // on phones the keyboard only opens when they tap the box
    return () => {
      document.body.style.overflow = prevOverflow; setVv(null);
      v?.removeEventListener("resize", sync); v?.removeEventListener("scroll", sync);
      window.removeEventListener("popstate", onPop); window.removeEventListener("keydown", onKey); clearTimeout(t);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    if (closing) return;
    if (pushed.current) { pushed.current = false; history.back(); }
    setClosing(true);
    setTimeout(() => { setOpen(false); setClosing(false); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160); // let the sheet slide away first
  };
  // Navigating from the chat REPLACES the entry opening it added, so Back goes to the page they were on, not to a hidden duplicate.
  const leave = (href: string) => {
    pushed.current = false; setOpen(false);
    if (/^https?:/.test(href)) window.open(href, "_blank", "noopener");
    else if (href.startsWith("tel:")) location.href = href;
    else router.replace(href);
  };

  const send = async (message: string) => {
    const m = message.trim();
    if (!m || busy) return;
    setText(""); setBusy(true);
    setMsgs((x) => [...x, { from: "me", text: m, fresh: true }]);
    const t0 = Date.now();
    let bot: Msg;
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: m }) });
      const d = await r.json();
      bot = { from: "bot", text: r.ok ? d.text : d.error || "Something went wrong. Please try again.", reply: r.ok ? d : undefined, fresh: true };
    } catch {
      bot = { from: "bot", text: "I can't reach the shop right now. Please check your internet and try again.", fresh: true };
    }
    await sleep(Math.max(0, MIN_THINK - (Date.now() - t0)));
    setMsgs((x) => [...x, bot]);
    setBusy(false);
  };

  if (path.startsWith("/admin") || path.startsWith("/reels") || path === "/offline") return null;
  const last = msgs[msgs.length - 1];
  const barBelow = path.startsWith("/product/") || path === "/cart" || path === "/checkout"; // these pages have their own fixed bottom bar: sit above it
  const sheetStyle = vv ? { top: vv.top, height: vv.h } : undefined; // phone: exactly the area above the keyboard

  return (
    <div className="ek-chat">
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Chat with us"
          className={`fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg active:scale-95 hover:bg-brand-700 md:bottom-6 md:right-6 ${barBelow ? "bottom-[calc(6.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(5.25rem+env(safe-area-inset-bottom))]"}`}>
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
        </button>
      )}
      {open && (
        <div role="dialog" aria-label="Shop assistant" style={sheetStyle}
          className={`${closing ? "ek-sheet-out" : "ek-sheet"} fixed inset-x-0 bottom-0 top-0 z-50 flex flex-col overflow-hidden bg-white sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:h-[34rem] sm:w-[22rem] sm:rounded-2xl sm:border sm:shadow-2xl`}>
          <div className="flex shrink-0 items-center justify-between bg-brand-600 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white sm:pt-3"
            onTouchStart={(e) => { swipe.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { if (swipe.current !== null && e.changedTouches[0].clientY - swipe.current > 70) close(); swipe.current = null; }}>
            <div><p className="font-semibold">enteCart assistant</p><p className="text-xs text-brand-100">Ask about products, orders, delivery</p></div>
            <button type="button" aria-label="Close chat" onClick={close} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-xl active:bg-white/20 hover:bg-white/15">✕</button>
          </div>

          <div ref={list} role="log" aria-live="polite" onScroll={(e) => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
            className="flex-1 overflow-y-auto overscroll-contain bg-gray-50 [-webkit-overflow-scrolling:touch]"><div ref={inner} className="space-y-3 p-3">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
                <div className={`space-y-2 ${m.from === "me" ? "max-w-[85%]" : "w-full max-w-[92%]"}`}>
                  {m.text && <p className={`${m.fresh ? "ek-msg" : ""} whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug ${m.from === "me" ? "ml-auto w-fit rounded-br-md bg-brand-600 text-white" : "w-fit rounded-bl-md bg-white text-gray-800 shadow-sm"}`}>{m.text}</p>}
                  {m.reply?.products && (
                    <div className="space-y-2">
                      {m.reply.products.map((p, n) => (
                        <Link key={p.id} style={m.fresh ? { animationDelay: `${0.12 + n * 0.07}s` } : undefined} href={`/product/${p.public_id || p.id}`} replace onClick={() => { pushed.current = false; setOpen(false); }}
                          className={`${m.fresh ? "ek-msg" : ""} flex min-h-[4.5rem] items-center gap-3 rounded-xl bg-white p-2 shadow-sm active:bg-brand-50 hover:bg-brand-50`}>
                          {p.image ? <Img src={p.image} alt="" sizes="64px" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <span className="h-16 w-16 shrink-0 rounded-lg bg-gray-100" />}
                          <span className="min-w-0 flex-1"><span className="line-clamp-2 block text-sm font-medium">{p.title}</span><span className="text-sm font-bold text-brand-700">{p.out ? <span className="text-xs font-medium text-red-600">Out of stock</span> : inr(p.price)}</span></span>
                          <span aria-hidden className="pr-1 text-gray-300">›</span>
                        </Link>
                      ))}
                    </div>
                  )}
                  {m.reply?.links && (
                    <div className={`${m.fresh ? "ek-msg" : ""} flex flex-wrap gap-2`} style={m.fresh ? { animationDelay: `${0.14 + (m.reply.products?.length || 0) * 0.07}s` } : undefined}>
                      {m.reply.links.map((l) => <button key={l.href + l.label} type="button" onClick={() => leave(l.href)} className="min-h-[2.5rem] rounded-full border border-brand-600 bg-white px-4 py-2 text-sm font-medium text-brand-700 active:bg-brand-50 hover:bg-brand-50">{l.label}</button>)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="ek-msg flex w-fit items-center rounded-2xl rounded-bl-md bg-white px-4 py-2.5 shadow-sm" role="status" aria-label="Loading reply">
                <svg viewBox="0 0 32 24" className="ek-cart h-6 w-8 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M1.5 2.5h4l3 12.5h14.5l3-9H7.2" />
                  <path d="M12 9.5h12" strokeWidth="1.5" opacity=".55" />
                  <g className="ek-wheel"><circle cx="11" cy="20" r="2.4" fill="currentColor" /><path d="M11 18.4v3.2" stroke="#fff" strokeWidth="1" /></g>
                  <g className="ek-wheel"><circle cx="21.5" cy="20" r="2.4" fill="currentColor" /><path d="M21.5 18.4v3.2" stroke="#fff" strokeWidth="1" /></g>
                </svg>
              </div>
            )}
          </div></div>

          {last?.reply?.quick && !busy && (
            <div key={msgs.length} className="ek-msg flex shrink-0 gap-2 overflow-x-auto overscroll-x-contain border-t bg-white px-3 py-2 [scrollbar-width:none]" style={{ animationDelay: ".2s" }}>
              {last.reply.quick.map((q) => <button key={q} type="button" onClick={() => send(q)} className="min-h-[2.5rem] shrink-0 rounded-full bg-brand-50 px-4 py-2 text-sm font-medium text-brand-700 active:bg-brand-100 hover:bg-brand-100">{q}</button>)}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send(text); input.current?.focus(); }}
            className={`flex shrink-0 gap-2 border-t bg-white px-3 pt-2.5 ${vv?.kb ? "pb-2.5" : "pb-[calc(0.625rem+env(safe-area-inset-bottom))]"}`}>
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Type your question…" className="input min-w-0 flex-1 !rounded-full !px-4" aria-label="Your message" enterKeyHint="send" autoComplete="off" autoCorrect="off" />
            <button className="btn-primary !rounded-full !px-5" disabled={busy || !text.trim()} aria-label="Send">Send</button>
          </form>
        </div>
      )}
    </div>
  );
}
