import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getHomeData, getSearchIndex } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { getUser } from "@/lib/session";
import { bad, clientIp, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rateLimit";
import { WELCOME_OFF, welcomeEligible } from "@/lib/welcome";
import { answer, type ChatProduct } from "@/lib/chatbot";

/** Shop assistant: POST { message } -> { text, links, products, quick }. No AI service, no cost (see lib/chatbot.ts). Order info is only ever the logged-in customer's own. */
export async function POST(req: Request) {
  const b = await readJson(req, 2_000);
  const message = typeof b?.message === "string" ? b.message.trim() : "";
  if (!message) return bad("Type a message");
  if (message.length > 200) return bad("Message is too long");
  if (!(await rateLimit(`chat:${clientIp(req)}`, 60, 600))) return bad("You're sending messages very fast. Please wait a minute.", 429);

  const [index, home, settings, user] = await Promise.all([getSearchIndex(), getHomeData("", null), getSettings(), getUser()]);
  const toChat = (p: Record<string, unknown>): ChatProduct => ({ id: Number(p.id), title: String(p.title), public_id: p.public_id ? String(p.public_id) : null, price: Number(p.price), image_url: String(p.image_url || ""), images: String(p.images || ""), stock: Number(p.stock) });

  const reply = await answer(message, {
    settings: { phone: settings.shop_phone, whatsapp: settings.shop_whatsapp, email: settings.shop_email, hours: settings.shop_hours },
    categories: home.cats.map((c) => ({ id: Number(c.id), name: String(c.name) })),
    products: index.map((p) => ({ ...toChat(p as unknown as Record<string, unknown>), category: p.category, description: p.description })),
    newest: home.arrivals.map((p) => toChat(p as unknown as Record<string, unknown>)),
    best: home.bestRow.map((p) => toChat(p as unknown as Record<string, unknown>)),
    welcomeVoucher: settings.welcome_voucher === "0" ? null : user ? ((await welcomeEligible(await db(), user.id)) ? WELCOME_OFF : null) : WELCOME_OFF,
    orders: user ? async () => (await (await db()).execute({ sql: "SELECT id, public_id, order_no, status, total, payment_method, payment_status FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 3", args: [user.id] }))
      .rows.map((o) => ({ id: Number(o.id), public_id: o.public_id ? String(o.public_id) : null, order_no: o.order_no ? String(o.order_no) : null, status: String(o.status), total: Number(o.total), online: o.payment_method === "online", paid: o.payment_status === "Paid" })) : null,
  });
  return NextResponse.json(reply, { headers: { "Cache-Control": "no-store" } });
}
