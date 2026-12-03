import { db } from "@/lib/db";
import { SITE_NAME, siteUrl } from "@/lib/site";
import { CATEGORY_JOIN, VISIBLE } from "@/lib/visibility";
import { productImages } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Google Merchant Center product feed (free product listings + Shopping ads).
 * In Merchant Center: Products > Feeds > add a "Scheduled fetch" of  https://YOUR-SITE/google-feed.xml  (once a day is plenty).
 * Shipping and tax are set in Merchant Center itself. Only visible products are listed; the admin-only cost price and reference link are never included.
 */
const esc = (s: unknown) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const tag = (name: string, v: unknown) => (v === undefined || v === null || v === "" ? "" : `<g:${name}>${esc(v)}</g:${name}>`);
const money = (n: number) => `${n.toFixed(2)} INR`;

export async function GET() {
  const base = siteUrl();
  const abs = (u: string) => (u.startsWith("/") ? base + (/^\/api\/images\/\d+$/.test(u) ? `${u}?w=1000` : u) : u);
  const c = await db();
  const r = await c.execute(`SELECT p.id, p.public_id, p.title, p.description, p.price, p.original_price, p.stock, p.image_url, p.images, pc.name AS category,
      (SELECT u.vendor_name FROM users u WHERE u.id = p.created_by) AS vendor
    FROM products p ${CATEGORY_JOIN} WHERE ${VISIBLE} AND p.public_id IS NOT NULL ORDER BY p.id DESC LIMIT 5000`);

  const items = r.rows.map((p) => {
    const price = Number(p.price), orig = Number(p.original_price || 0);
    const onSale = orig > price;
    const imgs = productImages({ images: String(p.images || ""), image_url: String(p.image_url || "") }).map(abs);
    if (!imgs.length) return ""; // Merchant Center rejects products without a picture
    const desc = String(p.description || "").replace(/\s+/g, " ").trim().slice(0, 5000) || String(p.title);
    return `<item>
${tag("id", p.public_id)}
${tag("title", String(p.title).slice(0, 150))}
${tag("description", desc)}
${tag("link", `${base}/product/${p.public_id}`)}
${tag("image_link", imgs[0])}
${imgs.slice(1, 10).map((u) => tag("additional_image_link", u)).join("\n")}
${tag("availability", Number(p.stock) > 0 ? "in_stock" : "out_of_stock")}
${tag("price", money(onSale ? orig : price))}
${onSale ? tag("sale_price", money(price)) : ""}
${tag("condition", "new")}
${tag("brand", p.vendor || SITE_NAME)}
${tag("identifier_exists", "no")}
${tag("product_type", p.category)}
</item>`.replace(/\n{2,}/g, "\n");
  }).filter(Boolean);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(SITE_NAME)}</title>
<link>${esc(base)}</link>
<description>${esc(SITE_NAME)} product feed</description>
${items.join("\n")}
</channel>
</rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900, s-maxage=3600", "X-Robots-Tag": "noindex" } });
}
