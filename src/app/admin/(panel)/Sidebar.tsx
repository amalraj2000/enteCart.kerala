"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "@/components/Toaster";

// Simple line icons (SVG path data, 24x24 grid). No emojis in the admin panel.
const ICONS: Record<string, string> = {
  dashboard: "M4 13h6V4H4v9zm10 7h6V4h-6v16zM4 20h6v-3H4v3z",
  tag: "M3 12V4h8l10 10-8 8L3 12zm5-4h.01",
  box: "M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6m-6 4h6",
  inbox: "M3 13l3-8h12l3 8v6H3v-6zm0 0h5l1 2h6l1-2h5",
  star: "M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7L12 3z",
  image: "M4 5h16v14H4V5zm0 11l5-5 4 4 3-3 4 4M9 9.5h.01",
  users: "M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 10a3 3 0 100-6 3 3 0 000 6zM21 20v-2a4 4 0 00-3-3.9M16 4.1a3 3 0 010 5.8",
  card: "M3 6h18v12H3V6zm0 4h18M7 15h3",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z",
  gear: "M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 00-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 002 1.2l.4 2.6h4l.4-2.6a7 7 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9",
};
const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-none stroke-current md:h-[18px] md:w-[18px]" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name]} /></svg>
);

const LINKS: [string, string, string, boolean?, boolean?][] = [
  ["/admin", "Dashboard", "dashboard"],
  ["/admin/categories", "Categories", "tag"],
  ["/admin/products", "Products", "box"],
  ["/admin/orders", "Orders", "receipt"],
  ["/admin/reviews", "Reviews", "star"],
  ["/admin/banners", "Banners", "image"],
  ["/admin/users", "Customers", "users"],
  ["/admin/payments", "Payments", "card", true], // owner-only
  ["/admin/admins", "Admins", "shield", true], // owner-only
  ["/admin/settings", "Settings", "gear", true], // owner-only
];

export default function Sidebar({ role, inbox }: { role: "admin" | "subadmin"; inbox: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { bar.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [path]); // phones: keep the open page's tab visible
  return (
    <aside className="md:w-56 md:shrink-0">
      <div ref={bar} className="card flex gap-1 overflow-x-auto p-2 [scrollbar-width:none] md:sticky md:top-24 md:flex-col md:overflow-visible">
        <p className="hidden px-3 pb-2 pt-1 text-xs font-bold uppercase tracking-wider text-gray-400 md:block">{role === "admin" ? "Super admin panel" : "Sub admin panel"}</p>
        {LINKS.filter(([, , , ownerOnly, switchable]) => (!ownerOnly || role === "admin") && (!switchable || inbox)).map(([href, label, icon]) => {
          const active = href === "/admin" ? path === href : path.startsWith(href) || (href === "/admin/orders" && path.startsWith("/admin/inbox-orders")); // inbox orders live under Orders
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={`flex min-w-[4.75rem] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-2.5 text-center text-xs font-medium transition md:min-w-0 md:flex-row md:justify-start md:gap-3 md:px-3 md:py-2 md:text-sm ${active ? "bg-brand-600 text-white shadow-sm" : "text-gray-700 hover:bg-brand-50"}`}>
              <Icon name={icon} />{label}
            </Link>
          );
        })}
        <button
          className="flex min-w-[4.75rem] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-2.5 text-center text-xs font-medium text-red-600 hover:bg-red-50 md:mt-2 md:flex-row md:justify-start md:gap-3 md:border-t md:px-3 md:pt-3 md:text-sm"
          onClick={async () => { await fetch("/api/admin/logout", { method: "POST" }); toast.success("Logged out"); router.replace("/"); router.refresh(); }}>
          <Icon name="logout" />Logout
        </button>
      </div>
    </aside>
  );
}
