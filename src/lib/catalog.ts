import { revalidateTag, unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CATEGORY_JOIN, VISIBLE } from "@/lib/visibility";
import type { Category } from "@/lib/types";
import type { CardProduct } from "@/components/ProductCard";
import type { BannerData } from "@/components/BannerSlider";
import { searchItems, type SearchResult } from "@/lib/search";
import { parseVideo, type VideoSrc } from "@/lib/video";

/**
 * Shop-front data is cached (shared by every visitor) and refreshed automatically after 60 s, or immediately whenever an admin
 * edits the catalog or a stock-changing order event happens (call revalidateCatalog() there). This turns ~6 database round trips per
 * page view into zero for almost every visitor. Checkout / order APIs never use this cache: stock is always enforced live.
 */
const TAG = "catalog";
export const revalidateCatalog = () => { try { revalidateTag(TAG); } catch { /* outside a request: harmless, the 60 s expiry still applies */ } };

let lastSoon = 0;
/** For customer-driven stock changes (orders/cancels). During a rush, purging the cache on every order would send every visitor
 *  back to the database, so it is done at most once every 5 s per instance (the 60 s expiry covers the rest; checkout always checks live stock). */
export const revalidateCatalogSoon = () => { if (Date.now() - lastSoon >= 5000) { lastSoon = Date.now(); revalidateCatalog(); } };

const NEW_DAYS = 14;        // a product is "New" for this many days after being added
const BEST_MIN_UNITS = 3;   // units sold before a product earns the "Best seller" badge
const COLS = "p.id, p.public_id, p.title, p.price, p.original_price, p.stock, p.sizes, p.image_url, p.images, p.category_id, p.created_at"; // cards don't need the (long) description
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const getHomeData = unstable_cache(
  async (q: string, catId: number | null) => {
    const c = await db();
    const where: string[] = [];
    const args: (string | number)[] = [];
    if (catId) { where.push("p.category_id = ?"); args.push(catId); }
    const filtered = !!q || !!catId;
    const isNewSql = `(p.created_at >= datetime('now', '-${NEW_DAYS} days')) AS is_new`;

    // All independent reads go out together (one round-trip of waiting instead of five in a row).
    const [cats, sold, products, banners, arrivals, sw, hl] = await Promise.all([
      c.execute("SELECT c.id, c.name, COUNT(p.id) AS count FROM categories c JOIN products p ON p.category_id = c.id WHERE c.status = 'active' AND p.status = 'active' GROUP BY c.id ORDER BY c.name"),
      c.execute(`SELECT ${COLS}, SUM(oi.qty) AS units FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id ${CATEGORY_JOIN}
                 WHERE o.status != 'Cancelled' AND ${VISIBLE} GROUP BY p.id ORDER BY units DESC, p.id DESC LIMIT 8`),
      c.execute({ sql: `SELECT ${COLS}, ${isNewSql}${q ? ", substr(p.description, 1, 600) AS description, pc.name AS category_name" : ""} FROM products p ${CATEGORY_JOIN} WHERE ${[VISIBLE, ...where].join(" AND ")} ORDER BY p.id DESC`, args }),
      filtered ? Promise.resolve({ rows: [] }) : c.execute("SELECT id, title, subtitle, button_text, link, image FROM banners WHERE active = 1 ORDER BY position, id"),
      filtered ? Promise.resolve({ rows: [] }) : c.execute(`SELECT ${COLS}, ${isNewSql} FROM products p ${CATEGORY_JOIN} WHERE ${VISIBLE} ORDER BY p.created_at DESC, p.id DESC LIMIT 4`),
      c.execute("SELECT key, value FROM settings WHERE key IN ('show_new_arrivals', 'show_best_sellers', 'show_highlights')"),
      filtered ? Promise.resolve({ rows: [] }) : c.execute(`SELECT ${COLS}, ${isNewSql} FROM products p ${CATEGORY_JOIN} WHERE ${VISIBLE} AND p.highlighted = 1 ORDER BY p.id DESC LIMIT 8`),
    ]);
    const off = new Set(sw.rows.filter((r) => String(r.value) === "0").map((r) => String(r.key))); // missing = on

    const soldRows = sold.rows as unknown as (CardProduct & { units: number })[];
    const bestIds = new Set(soldRows.filter((s) => Number(s.units) >= BEST_MIN_UNITS).slice(0, 4).map((s) => Number(s.id)));
    const mark = (p: CardProduct): CardProduct => ({ ...plain(p), best: bestIds.has(Number(p.id)) });
    let prods = products.rows as unknown as CardProduct[];
    let search: { mode: SearchResult<never>["mode"]; suggestion: string | null } | null = null;
    if (q) { // typo-tolerant search with Malayalam / Manglish support (lib/search.ts); descriptions are only needed for matching, not for the cards
      const r = searchItems(q, prods.map((p) => plain({ ...p, id: Number(p.id) })) as unknown as (CardProduct & { description: string; category_name: string })[]);
      search = { mode: r.mode, suggestion: r.suggestion };
      prods = r.hits.map(({ _score: _s, description: _d, category_name: _c, ...rest }) => rest as unknown as CardProduct);
    }
    const newIds = new Set(prods.filter((p) => p.is_new).map((p) => Number(p.id)));
    return plain({
      cats: cats.rows as unknown as Category[],
      products: prods.map(mark),
      search,
      arrivals: (arrivals.rows as unknown as CardProduct[]).map((p) => ({ ...mark(p), is_new: p.is_new })),
      bestRow: soldRows.filter((s) => Number(s.units) > 0).slice(0, 4).map((p) => ({ ...mark(p), is_new: newIds.has(Number(p.id)) ? 1 : 0 })),
      highlights: (hl.rows as unknown as CardProduct[]).map((p) => ({ ...mark(p), is_new: p.is_new })),
      banners: banners.rows as unknown as BannerData[],
      showArrivals: !off.has("show_new_arrivals"),
      showBest: !off.has("show_best_sellers"),
      showHighlights: !off.has("show_highlights"),
    });
  },
  ["home-v3"], { tags: [TAG], revalidate: 60 },
);

export const getProduct = unstable_cache(
  async (publicId: string) => {
    const c = await db();
    const r = await c.execute({ sql: `SELECT p.*, c.name AS category_name
            FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.public_id = ? AND p.status = 'active' AND (c.id IS NULL OR c.status = 'active')`, args: [publicId] });
    if (!r.rows[0]) return null;
    const { product_link: _admin, meesho_price: _cost, ...pub } = plain(r.rows[0]) as Record<string, unknown>; // admin-only reference link never leaves the server
    return pub;
  },
  ["product-v3"], { tags: [TAG], revalidate: 60 },
);

/** Old links (/product/12) → the product's new public id, so shared / indexed / bookmarked links keep working. null = not visible. */
export const publicIdForLegacyId = unstable_cache(
  async (id: number) => {
    const c = await db();
    const r = await c.execute({ sql: `SELECT p.public_id FROM products p ${CATEGORY_JOIN} WHERE p.id = ? AND ${VISIBLE}`, args: [id] });
    return r.rows[0]?.public_id ? String(r.rows[0].public_id) : null;
  },
  ["product-legacy-v1"], { tags: [TAG], revalidate: 60 },
);


/** Light copy of every visible product for the search-as-you-type box (/api/search). Cached like the rest of the catalog. */
export type SuggestDoc = { id: number; public_id: string | null; title: string; price: number; image_url: string; images: string; stock: number; category_id: number | null; category: string; description: string };
export const getSearchIndex = unstable_cache(
  async (): Promise<SuggestDoc[]> => {
    const c = await db();
    const r = await c.execute(`SELECT p.id, p.public_id, p.title, p.price, p.image_url, p.images, p.stock, p.category_id, COALESCE(pc.name, '') AS category, substr(p.description, 1, 300) AS description
      FROM products p ${CATEGORY_JOIN} WHERE ${VISIBLE} ORDER BY p.id DESC LIMIT 2000`);
    return plain(r.rows).map((x: Record<string, unknown>) => ({ ...x, id: Number(x.id) })) as SuggestDoc[];
  },
  ["search-index-v1"], { tags: [TAG], revalidate: 60 },
);

/** Reels: every visible product that has a playable video (uploaded, YouTube / Vimeo, or a direct file link), newest first. `enabled` = the owner's switch (Admin → Settings). */
export type ReelProduct = { id: number; public_id: string; title: string; price: number; original_price: number | null; stock: number; sizes: string; image_url: string; video: VideoSrc };
export const getReelsData = unstable_cache(
  async (): Promise<{ enabled: boolean; reels: ReelProduct[] }> => {
    const c = await db();
    const [sw, r] = await Promise.all([
      c.execute("SELECT value FROM settings WHERE key = 'show_reels'"),
      c.execute(`SELECT p.id, p.public_id, p.title, p.price, p.original_price, p.stock, p.sizes, p.image_url, p.video_url FROM products p ${CATEGORY_JOIN}
                 WHERE ${VISIBLE} AND p.public_id IS NOT NULL AND p.video_url IS NOT NULL AND p.video_url != '' ORDER BY p.id DESC LIMIT 40`),
    ]);
    const reels = r.rows.flatMap((x) => {
      const video = parseVideo(String(x.video_url));
      return video ? [{ id: Number(x.id), public_id: String(x.public_id), title: String(x.title), price: Number(x.price), original_price: x.original_price == null ? null : Number(x.original_price), stock: Number(x.stock), sizes: String(x.sizes || ""), image_url: String(x.image_url || ""), video }] : [];
    });
    return { enabled: String(sw.rows[0]?.value ?? "1") !== "0", reels };
  },
  ["reels-v1"], { tags: [TAG], revalidate: 60 },
);
