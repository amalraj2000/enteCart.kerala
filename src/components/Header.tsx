"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useApp } from "./Providers";
import { toast } from "./Toaster";
import AdminMenu from "./AdminMenu";
import NotificationBell from "./NotificationBell";
import Img from "./Img";
import { inr } from "@/lib/types";

type Sug = { products: { id: number; public_id: string | null; title: string; price: number; image: string; out: boolean }[]; categories: { id: number; name: string }[]; suggestion: string | null };

/** Header search with suggestions as you type: products, categories and a corrected spelling. Works with the keyboard (arrows, Enter, Esc). */
function SearchBox() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") || "");
  const [sug, setSug] = useState<Sug | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLFormElement>(null);
  const seq = useRef(0);

  useEffect(() => { setQ(sp.get("q") || ""); }, [sp]);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setSug(null); return; }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(text)}`);
        if (r.ok && id === seq.current) { setSug(await r.json()); setActive(-1); }
      } catch { /* offline: the normal Search button still works */ }
    }, 180);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, []);

  const go = (text: string) => { setOpen(false); router.push(text.trim() ? `/?q=${encodeURIComponent(text.trim())}` : "/"); };
  // rows the keyboard can move through, in the order they are shown
  const rows: { href: string; label: string }[] = [
    ...(sug?.products || []).map((p) => ({ href: `/product/${p.public_id || p.id}`, label: p.title })),
    ...(sug?.categories || []).map((c) => ({ href: `/?category=${c.id}`, label: c.name })),
  ];
  const show = open && q.trim().length >= 2 && !!sug && (rows.length > 0 || !!sug.suggestion);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (!show || !rows.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % rows.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? rows.length - 1 : a - 1)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); setOpen(false); router.push(rows[active].href); }
  };

  return (
    <form ref={box} role="search" onSubmit={(e) => { e.preventDefault(); go(q); }} className="relative flex flex-1">
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        placeholder="Search for products…" maxLength={100} className="input rounded-r-none" autoComplete="off" enterKeyHint="search"
        role="combobox" aria-expanded={show} aria-controls="search-suggest" aria-autocomplete="list" aria-activedescendant={active >= 0 ? `sg-${active}` : undefined} />
      <button className="btn-primary rounded-l-none">Search</button>
      {show && sug && (
        <div id="search-suggest" role="listbox" className="card absolute left-0 right-0 top-full z-50 mt-1 max-h-[70vh] overflow-y-auto p-1 shadow-lg">
          {sug.suggestion && (
            <button type="button" className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-brand-50" onClick={() => { setQ(sug.suggestion!); go(sug.suggestion!); }}>
              Did you mean <b className="text-brand-700">{sug.suggestion}</b>?
            </button>
          )}
          {sug.products.map((p, i) => (
            <Link key={p.id} id={`sg-${i}`} role="option" aria-selected={active === i} href={`/product/${p.public_id || p.id}`} onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded px-2 py-1.5 hover:bg-brand-50 ${active === i ? "bg-brand-50" : ""}`}>
              {p.image ? <Img src={p.image} alt="" sizes="40px" className="h-10 w-10 shrink-0 rounded object-cover" /> : <span className="h-10 w-10 shrink-0 rounded bg-gray-100" />}
              <span className="min-w-0 flex-1 truncate text-sm">{p.title}</span>
              <span className="shrink-0 text-sm font-semibold">{p.out ? <span className="text-xs font-medium text-red-600">Out of stock</span> : inr(p.price)}</span>
            </Link>
          ))}
          {sug.categories.map((c, j) => {
            const i = sug.products.length + j;
            return (
              <Link key={`c${c.id}`} id={`sg-${i}`} role="option" aria-selected={active === i} href={`/?category=${c.id}`} onClick={() => setOpen(false)}
                className={`block rounded px-3 py-2 text-sm hover:bg-brand-50 ${active === i ? "bg-brand-50" : ""}`}>
                <span className="text-gray-500">Category: </span><b>{c.name}</b>
              </Link>
            );
          })}
          <button type="submit" className="mt-1 block w-full rounded border-t px-3 py-2 text-left text-sm font-medium text-brand-700 hover:bg-brand-50">See all results for “{q.trim()}”</button>
        </div>
      )}
    </form>
  );
}

export default function Header({ showReels = false }: { showReels?: boolean }) {
  const { user, authReady, openAuth, logout, cartCount, wishlist } = useApp();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  if (usePathname().startsWith("/admin"))
    return (
      <header className="sticky top-0 z-40 border-b border-brand-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <span><img src="/logo-full.png" alt="enteCart.kerala" width="1015" height="264" className="h-9 w-auto md:h-10" /></span>
          <div className="flex items-center gap-2"><NotificationBell endpoint="/api/admin/notifications" emptyText="We’ll tell you here when a new order or review comes in." /><AdminMenu /></div>
        </div>
      </header>
    );
  return (
    <header className="sticky top-0 z-40 border-b border-brand-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 md:py-3">
        <Link href="/" aria-label="enteCart.kerala home"><img src="/logo-full.png" alt="enteCart.kerala" width="1015" height="264" className="h-9 w-auto md:h-10" /></Link>
        <div className="order-3 flex w-full md:order-none md:w-auto md:flex-1 md:px-6"><Suspense><SearchBox /></Suspense></div>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Link href="/wishlist" className="btn-outline relative !hidden !px-3 md:!inline-flex" aria-label={`Wishlist (${wishlist.length})`} title="Wishlist">
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 2.8 5 6.2 5c2 0 3.2 1 3.8 2 .6-1 1.8-2 3.8-2 3.4 0 5.3 3.3 3.8 6.7C19.5 16.4 12 21 12 21z" /></svg>
            {wishlist.length > 0 && <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs text-white">{wishlist.length}</span>}
          </Link>
          {showReels && <Link href="/reels" className="btn-outline !hidden md:!inline-flex" aria-label="Reels: watch and shop">
            <svg viewBox="0 0 24 24" className="mr-1.5 h-5 w-5 fill-none stroke-current" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M10 8.500v7l6-3.500z" /></svg>Reels
          </Link>}
          <Link href="/cart" className="btn-outline relative !hidden md:!inline-flex" aria-label="Cart">
            🛒 Cart
            {cartCount > 0 && <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs text-white">{cartCount}</span>}
          </Link>
          {!authReady ? null : user ? (<>
            <NotificationBell userId={user.id} />
            <div className="relative">
              <button className="flex items-center gap-2 rounded-full bg-brand-600 py-1 pl-1 pr-2 text-sm font-semibold text-white hover:bg-brand-700 md:pr-4" onClick={() => setMenu(!menu)} aria-label="Account menu">
                {user.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/25">{(user.name || user.identifier)[0].toUpperCase()}</span>
                )}
                <span className="hidden md:inline">{(user.name?.split(" ")[0] || user.identifier.split("@")[0]).slice(0, 12)}</span>
              </button>
              {menu && (
                <div className="card absolute right-0 z-50 mt-2 w-48 p-1 text-base md:text-sm" onClick={() => setMenu(false)}>
                  <Link href="/account" className="block rounded px-3 py-3 md:py-2 hover:bg-brand-50">Profile settings</Link>
                  <Link href="/orders" className="block rounded px-3 py-3 md:py-2 hover:bg-brand-50">My Orders</Link>
                  <Link href="/wishlist" className="block rounded px-3 py-3 md:py-2 hover:bg-brand-50">My Wishlist</Link>
                  <button className="block w-full rounded px-3 py-3 text-left hover:bg-brand-50 md:py-2" onClick={async () => { await logout(); toast.success("Logged out"); router.push("/"); }}>Logout</button>
                </div>
              )}
            </div>
          </>) : (
            <button className="btn-primary !min-h-10 !px-4" onClick={() => openAuth()}>Login<span className="hidden md:inline">&nbsp;/ Register</span></button>
          )}
        </div>
      </div>
    </header>
  );
}
