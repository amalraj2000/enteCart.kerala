"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { currentSeason, SEASONS, type SeasonKey } from "@/lib/season";

const INTERACTIVE = "a, button, summary, label, select, input, textarea, [role=button]";

// King Mahabali (Maveli): red-and-gold crown, white moustache, round belly, cream-and-gold mundu.
function Maveli() {
  return (
    <svg width="38" height="46" viewBox="0 0 38 46" aria-hidden="true">
      <path d="M9 11 L11 3 L15 8 L19 1 L23 8 L27 3 L29 11 Z" fill="#c8102e" stroke="#d4a017" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="9" y="10" width="20" height="3.5" rx="1.5" fill="#d4a017" />
      <circle cx="19" cy="21" r="8" fill="#e8b48a" />
      <circle cx="16" cy="20" r="1" fill="#3b2314" /><circle cx="22" cy="20" r="1" fill="#3b2314" />
      <path d="M10 25 Q14 21.5 19 24.5 Q24 21.5 28 25 Q24 28 19 25.8 Q14 28 10 25 Z" fill="#fff" stroke="#cfcfcf" strokeWidth=".6" />
      <ellipse cx="19" cy="35" rx="11" ry="9.5" fill="#e8b48a" />
      <path d="M8.5 33 Q19 40 29.5 33 L31 44 H7 Z" fill="#fdf3d8" stroke="#d4a017" strokeWidth="1.6" />
      <path d="M7 44 H31" stroke="#d4a017" strokeWidth="2" />
    </svg>
  );
}

// Customer side only: the staff panel (/admin) never gets the festival cursor.
export default function Cursor() {
  const path = usePathname() || "";
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  return <CursorInner />;
}

function CursorInner() {
  const [on, setOn] = useState(false);
  const [season, setSeason] = useState<SeasonKey | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const pos = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || calm) return;
    setSeason(currentSeason(new Date(), window.location.search));
    setOn(true);
  }, []);

  useEffect(() => {
    if (!on) return;
    const el = pos.current!, b = body.current!;
    const target = { x: -100, y: -100 }, cur = { x: -100, y: -100 };
    let seen = false, raf = 0, last = performance.now();
    const sparks = new Set<HTMLElement>();
    b.dataset.state = "hidden";

    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      const k = 1 - Math.exp(-dt / 0.12); // ≈ 0.45s ease-out follow
      cur.x += (target.x - cur.x) * k; cur.y += (target.y - cur.y) * k;
      el.style.transform = `translate3d(${cur.x}px,${cur.y}px,0)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const move = (e: MouseEvent) => {
      target.x = e.clientX; target.y = e.clientY;
      if (!seen) { seen = true; cur.x = target.x; cur.y = target.y; }
      const hit = (e.target as Element | null)?.closest?.(INTERACTIVE);
      b.dataset.hover = hit ? "1" : "0";
      if (b.dataset.state === "hidden") b.dataset.state = "";
    };
    const hide = () => { b.dataset.state = "hidden"; };
    const leave = (e: MouseEvent) => { if (!e.relatedTarget) hide(); };
    const down = () => { b.dataset.state = "down"; };
    const up = () => { b.dataset.state = ""; };
    const click = (e: MouseEvent) => {
      if (!season) return;
      for (let i = 0; i < 8; i++) {
        const s = document.createElement("span");
        s.setAttribute("aria-hidden", "true");
        s.textContent = SEASONS[season].burst[Math.floor(Math.random() * SEASONS[season].burst.length)];
        s.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;pointer-events:none;z-index:200;font-size:18px;margin:-9px 0 0 -9px;will-change:transform,opacity`;
        document.body.appendChild(s); sparks.add(s);
        const ang = Math.random() * Math.PI * 2, dist = 36 + Math.random() * 44;
        const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist, rot = (Math.random() - 0.5) * 540;
        const a = s.animate([
          { transform: "translate(0,0) rotate(0deg) scale(.6)", opacity: 1 },
          { transform: `translate(${dx}px,${dy}px) rotate(${rot / 2}deg) scale(1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${dx}px,${dy + 24}px) rotate(${rot}deg) scale(.9)`, opacity: 0 },
        ], { duration: 900, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
        a.onfinish = () => { s.remove(); sparks.delete(s); };
      }
    };

    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    window.addEventListener("click", click);
    window.addEventListener("blur", hide);
    document.documentElement.addEventListener("mouseleave", hide);
    document.addEventListener("mouseout", leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("click", click);
      window.removeEventListener("blur", hide);
      document.documentElement.removeEventListener("mouseleave", hide);
      document.removeEventListener("mouseout", leave);
      sparks.forEach((s) => s.remove()); sparks.clear();
    };
  }, [on, season]);

  if (!on) return null;
  return (
    <div ref={pos} aria-hidden="true" className="fx-cursor-pos">
      <div ref={body} className="fx-cursor" data-season={season ?? undefined}>
        {season && <span className="fx-cursor-icon">{season === "onam" ? <Maveli /> : SEASONS[season].icon}</span>}
      </div>
    </div>
  );
}
