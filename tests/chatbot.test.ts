import { describe, expect, it } from "vitest";
import { answer, detectIntent, parsePrice, type ChatCtx, type ChatProduct } from "@/lib/chatbot";

const P = (id: number, title: string, price: number, stock = 5, category = ""): ChatProduct & { category: string } => ({ id, public_id: `p${id}`, title, price, image_url: "", stock, category });
const products = [P(1, "Cotton Saree", 450, 5, "Sarees"), P(2, "Silk Saree", 1800, 5, "Sarees"), P(3, "Leather Slippers", 299), P(4, "Steel Bottle", 199, 0)];
const ctx = (o: Partial<ChatCtx> = {}): ChatCtx => ({
  settings: { phone: "+919999999999", whatsapp: "919999999999", email: "shop@example.com", hours: "9am-6pm" },
  categories: [{ id: 1, name: "Sarees" }], products, newest: [products[0]], best: [], welcomeVoucher: 10, orders: null, ...o,
});

describe("intent detection", () => {
  const cases: [string, string][] = [
    ["hi", "greet"], ["Hello there", "greet"], ["ഹായ്", "greet"], ["thanks", "thanks"], ["നന്ദി", "thanks"],
    ["where is my order", "track"], ["track order", "track"], ["my orders", "orders"], ["ഓർഡർ", "orders"],
    ["cancel my order", "cancel"], ["can I return", "returns"], ["refund", "returns"], ["open my cart", "cart"], ["wishlist", "wishlist"],
    ["how to order", "howto"], ["delivery time", "delivery"], ["how many days", "delivery"], ["ഡെലിവറി", "delivery"],
    ["cod available?", "payment"], ["upi payment", "payment"], ["contact number", "contact"], ["whatsapp", "whatsapp"],
    ["any offers", "voucher"], ["categories", "categories"], ["new arrivals", "new"], ["best sellers", "best"],
    ["change password", "account"], ["login", "login"], ["help", "help"],
    ["cotton saree", "search"], ["saree under 500", "search"], ["ചെരുപ്പ്", "search"],
  ];
  for (const [text, intent] of cases) it(`"${text}" is ${intent}`, () => expect(detectIntent(text)).toBe(intent));
  const more: [string, string][] = [
    ["helo", "greet"], ["ok", "ack"], ["okay", "ack"], ["ശരി", "ack"], ["hellooo", "greet"], ["hlo", "greet"], ["heyy", "greet"], ["hiii", "greet"], ["hy", "greet"], ["namaskaram", "greet"],
    ["what is your name", "identity"], ["who are you", "identity"], ["are you a bot", "identity"], ["how are you", "smalltalk"],
    ["delivry time", "delivery"], ["paymnt options", "payment"], ["oder status", "track"], ["cancelation", "cancel"], ["wishlst", "wishlist"],
    ["my parcel is damaged", "issue"], ["i did not receive my order", "issue"], ["do you deliver to bangalore", "areas"], ["give me gst bill", "invoice"], ["is it original", "quality"],
  ];
  for (const [text, intent] of more) it(`"${text}" is ${intent}`, () => expect(detectIntent(text)).toBe(intent));
  it("a greeting with a real question is not just a greeting", () => expect(detectIntent("hi where is my order")).toBe("track"));
});

describe("price parsing", () => {
  it("reads limits", () => {
    expect(parsePrice("saree under 500").max).toBe(500);
    expect(parsePrice("below ₹300 kurti").max).toBe(300);
    expect(parsePrice("saree above 1000").min).toBe(1000);
    expect(parsePrice("between 200 and 400")).toMatchObject({ min: 200, max: 400 });
    expect(parsePrice("saree 500 താഴെ").max).toBe(500);
    expect(parsePrice("cotton saree").max).toBeUndefined();
  });
  it("removes the price words from the search text", () => { expect(parsePrice("saree under 500").rest.trim()).toBe("saree"); });
});

describe("answers", () => {
  it("finds products and respects the price limit", async () => {
    const r = await answer("saree under 500", ctx());
    expect(r.products?.map((p) => p.id)).toEqual([1]);
  });
  it("finds products from Malayalam / Manglish words", async () => {
    expect((await answer("sari venam", ctx())).products?.length).toBeGreaterThan(0);
    expect((await answer("ചെരുപ്പ്", ctx())).products?.[0].id).toBe(3);
  });
  it("lists products by price only", async () => {
    expect((await answer("under 300", ctx())).products?.map((p) => p.id)).toEqual([4, 3]);
  });
  it("says so when nothing matches and offers help", async () => {
    const r = await answer("zzzzqqq", ctx());
    expect(r.products).toBeUndefined();
    expect(r.quick?.length).toBeGreaterThan(0);
  });
  it("asks guests to log in before showing orders, never leaking any", async () => {
    const r = await answer("my orders", ctx());
    expect(r.text).toMatch(/log in/i);
    expect(r.links?.some((l) => l.href.startsWith("/orders/"))).toBe(false);
  });
  it("shows only the logged-in customer's latest orders", async () => {
    const r = await answer("where is my order", ctx({ orders: async () => [{ id: 7, public_id: "abc", order_no: "EC-2026-0001", status: "Shipped", total: 450, online: false, paid: false }] }));
    expect(r.text).toContain("EC-2026-0001: Shipped");
    expect(r.links?.[0].href).toBe("/orders/abc");
  });
  it("answers delivery, cancellation and payment from shop facts", async () => {
    expect((await answer("delivery time", ctx())).text).toMatch(/3–7 working days/);
    expect((await answer("can I cancel", ctx())).text).toMatch(/Placed/);
    expect((await answer("cod?", ctx())).text).toMatch(/Cash on Delivery/);
  });
  it("gives contact details and a WhatsApp link", async () => {
    const r = await answer("contact", ctx());
    expect(r.text).toContain("+919999999999");
    expect(r.links?.some((l) => l.href === "https://wa.me/919999999999")).toBe(true);
  });
  it("hides the voucher when it is off", async () => {
    expect((await answer("any offers", ctx({ welcomeVoucher: 10 }))).text).toMatch(/₹10/);
    expect((await answer("any offers", ctx({ welcomeVoucher: null }))).text).toMatch(/no offer/i);
  });
  it("replies in Malayalam to Malayalam", async () => {
    expect((await answer("ഡെലിവറി", ctx())).text).toMatch(/[ഀ-ൿ]/);
  });
  it("greets even when 'hello' is mistyped", async () => {
    expect((await answer("helo", ctx())).text).toMatch(/assistant/i);
  });
  it("answers who it is instead of searching for the words", async () => {
    const r = await answer("what is your name", ctx());
    expect(r.text).toMatch(/enteCart/);
    expect(r.products).toBeUndefined();
  });
  it("does not turn an unanswerable question into a product search", async () => {
    const r = await answer("what is the capital of france", ctx());
    expect(r.products).toBeUndefined();
    expect(r.text).toMatch(/not sure/i);
    expect(r.links?.length).toBeGreaterThan(0);
  });
  it("still searches for products phrased as questions", async () => {
    expect((await answer("do you have cotton saree?", ctx())).products?.[0].id).toBe(1);
    expect((await answer("is leather slippers available", ctx())).products?.[0].id).toBe(3);
  });
  it("apologises for problems and offers contact", async () => {
    const r = await answer("my parcel is damaged", ctx());
    expect(r.text).toMatch(/sorry/i);
    expect(r.links?.some((l) => l.href === "/contact")).toBe(true);
  });
  it("handles empty-ish and very long input safely", async () => {
    expect((await answer("???", ctx())).text).toBeTruthy();
    expect((await answer("a".repeat(5000), ctx())).text).toBeTruthy();
  });
});
