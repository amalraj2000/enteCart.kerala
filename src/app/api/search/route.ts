import { NextResponse } from "next/server";
import { getSearchIndex } from "@/lib/catalog";
import { searchItems } from "@/lib/search";
import { productImages } from "@/lib/types";

/** Search-as-you-type suggestions: a few products, matching categories and a "did you mean" spelling. Public, read-only, cached index. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ products: [], categories: [], suggestion: null });
  const docs = await getSearchIndex();
  const r = searchItems(q, docs, { typing: true });
  const fix = r.hits.length ? null : r.suggestion;
  const hits = r.hits.length || !fix ? r.hits : searchItems(fix, docs, { typing: true }).hits;

  const cats = new Map<number, string>();
  for (const d of docs) if (d.category_id && d.category) cats.set(d.category_id, d.category);
  const catHits = searchItems(q, [...cats].map(([id, title]) => ({ id, title })), { typing: true }).hits.slice(0, 2);

  return NextResponse.json(
    {
      products: hits.slice(0, 6).map((h) => ({ id: h.id, public_id: h.public_id, title: h.title, price: h.price, image: productImages(h)[0] || "", out: h.stock <= 0 })),
      categories: catHits.map((c) => ({ id: c.id, name: c.title })),
      suggestion: fix,
    },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120" } },
  );
}
