import { unstable_cache } from "next/cache";
import { db } from "./db";
import { DEFAULT_THEME, themeById } from "./themes";

export const SETTING_KEYS = ["shop_phone", "shop_whatsapp", "shop_email", "shop_address", "shop_hours", "shop_about", "social_instagram", "social_facebook", "social_youtube", "show_new_arrivals", "show_best_sellers", "show_highlights", "welcome_voucher", "show_reels", "santa_mascot", "maveli_mascot", "festival_cursor", "theme_color"] as const;
/** On/off switches stored as "1" / "0". A missing value means ON, so the sections stay visible until the owner turns them off. */
export const TOGGLE_KEYS = ["show_new_arrivals", "show_best_sellers", "show_highlights", "welcome_voucher", "show_reels", "santa_mascot", "festival_cursor"] as const;
export type Settings = Record<(typeof SETTING_KEYS)[number], string>;

/** Public shop details shown in the footer and on the contact page (edited in admin → Settings). */
export async function getSettings(): Promise<Settings> {
  const c = await db();
  const rows = (await c.execute("SELECT key, value FROM settings")).rows;
  const m = new Map(rows.map((r) => [String(r.key), String(r.value)]));
  return Object.fromEntries(SETTING_KEYS.map((k) => [k, m.get(k) ?? ((TOGGLE_KEYS as readonly string[]).includes(k) ? "1" : k === "theme_color" ? DEFAULT_THEME : "")])) as Settings;
}

/**
 * Owner's switch for ONLINE payment at checkout (Admin → Payments). Stored in `settings` as "1"/"0"; missing = ON.
 * Deliberately not part of SETTING_KEYS, so saving the shop-details form can never flip it.
 * It only affects NEW orders — customers with an existing unpaid online order can still pay it.
 */
export const ONLINE_PAYMENTS_KEY = "online_payments";
export async function onlinePaymentsEnabled(): Promise<boolean> {
  const c = await db();
  const r = (await c.execute({ sql: "SELECT value FROM settings WHERE key = ?", args: [ONLINE_PAYMENTS_KEY] })).rows[0];
  return String(r?.value ?? "1") !== "0";
}

/** Owner's switch for the little Santa on the checkout (Admin → Settings → Festive). Missing = ON. */
export async function santaEnabled(): Promise<boolean> {
  const r = (await (await db()).execute({ sql: "SELECT value FROM settings WHERE key = 'santa_mascot'", args: [] })).rows[0];
  return String(r?.value ?? "1") !== "0";
}

/** Owner's switch for Maveli on the checkout during Onam (Admin → Settings → Festive). Missing = OFF (it is seasonal, so the owner turns it on). */
export async function maveliEnabled(): Promise<boolean> {
  const r = (await (await db()).execute({ sql: "SELECT value FROM settings WHERE key = 'maveli_mascot'", args: [] })).rows[0];
  return String(r?.value ?? "0") === "1";
}

/** Owner's switch for the festival mouse cursor (Admin → Settings → Festive). Missing = ON. Cached like the theme; saving Settings revalidates it. */
export const festivalCursorEnabled = unstable_cache(async () => {
  const r = (await (await db()).execute({ sql: "SELECT value FROM settings WHERE key = 'festival_cursor'", args: [] })).rows[0];
  return String(r?.value ?? "1") !== "0";
}, ["festival-cursor"], { tags: ["catalog"], revalidate: 300 });

/** The shop's colour theme for the layout and manifest. Cached (tag "catalog"): saving Settings calls revalidateCatalog(), so a change shows up at once. */
export const getTheme = unstable_cache(async () => {
  const r = (await (await db()).execute({ sql: "SELECT value FROM settings WHERE key = 'theme_color'", args: [] })).rows[0];
  return themeById(r?.value);
}, ["shop-theme"], { tags: ["catalog"], revalidate: 300 });
