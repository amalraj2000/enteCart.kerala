"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

/**
 * The one full-screen shell for every admin Add / Edit / View form (covers the whole window, sidebar included).
 * Give it `onClose` (state-driven forms) or `closeHref` (forms that live on their own route).
 */
export default function FullScreen({ title, subtitle, onClose, closeHref, backLabel = "Back", busy, children }: {
  title: string; subtitle?: string; onClose?: () => void; closeHref?: string; backLabel?: string; busy?: boolean; children: React.ReactNode;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const close = () => { if (busy) return; onClose ? onClose() : closeHref && router.push(closeHref); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) { onClose ? onClose() : closeHref && router.push(closeHref); } };
    window.addEventListener("keydown", key);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = prev; };
  }, [onClose, closeHref, busy, router]);
  const back = "flex shrink-0 items-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50";
  if (!mounted) return null;
  // Rendered on <body>: the page fade-in wrapper (app/template.tsx) would otherwise trap a fixed overlay below the header.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex h-[100dvh] flex-col bg-gray-50">
      <div className="flex items-center gap-3 border-b bg-white px-4 py-3 sm:px-8">
        {closeHref && !onClose
          ? <Link href={closeHref} className={back}>← {backLabel}</Link>
          : <button type="button" className={back} onClick={close} disabled={busy}>← {backLabel}</button>}
        <div className="min-w-0"><h1 className="truncate text-lg font-bold">{title}</h1>{subtitle && <p className="truncate text-xs text-gray-500">{subtitle}</p>}</div>
        <button type="button" aria-label="Close" onClick={close} disabled={busy} className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-gray-500 hover:bg-gray-100">✕</button>
      </div>
      <div className="flex-1 overflow-y-auto"><div className="mx-auto w-full max-w-4xl p-4 sm:p-8">{children}</div></div>
    </div>,
    document.body,
  );
}
