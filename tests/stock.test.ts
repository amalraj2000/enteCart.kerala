import { beforeEach, describe, expect, it } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { restockOrder, reserveOrder } from "@/lib/orderStock";
import { stockProblems } from "@/lib/stockCheck";
import { validateOrderItems } from "@/lib/validate";
import { canCancel } from "@/lib/orderPolicy";
import { WELCOME_OFF, welcomeDiscount, welcomeEligible } from "@/lib/welcome";

let c: Client;
const stock = async (id: number) => Number((await c.execute({ sql: "SELECT stock FROM products WHERE id = ?", args: [id] })).rows[0].stock);

beforeEach(async () => {
  c = createClient({ url: ":memory:" });
  await c.executeMultiple(`
    CREATE TABLE products (id INTEGER PRIMARY KEY, title TEXT, stock INTEGER);
    CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, status TEXT);
    CREATE TABLE order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, qty INTEGER);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    INSERT INTO products VALUES (1, 'Saree', 5), (2, 'Kurti', 1);
    INSERT INTO orders VALUES (10, 7, 'Placed');
    INSERT INTO order_items (order_id, product_id, qty) VALUES (10, 1, 2), (10, 1, 1), (10, 2, 1);
  `);
});

describe("stock when an order is cancelled / re-opened", () => {
  it("restockOrder puts every line back (sizes of one product add up)", async () => {
    await c.execute("UPDATE products SET stock = 2 WHERE id = 1"); await c.execute("UPDATE products SET stock = 0 WHERE id = 2");
    await restockOrder(c, 10);
    expect(await stock(1)).toBe(5);
    expect(await stock(2)).toBe(1);
  });
  it("reserveOrder takes stock out again", async () => {
    expect(await reserveOrder(c, 10)).toBe(true);
    expect(await stock(1)).toBe(2);
    expect(await stock(2)).toBe(0);
  });
  it("reserveOrder changes nothing when any product is short", async () => {
    await c.execute("UPDATE products SET stock = 0 WHERE id = 2");
    expect(await reserveOrder(c, 10)).toBe(false);
    expect(await stock(1)).toBe(5); // the first line was rolled back
    expect(await stock(2)).toBe(0);
  });
  it("stock never goes negative: the conditional UPDATE used at checkout refuses to oversell", async () => {
    const take = (n: number) => c.execute({ sql: "UPDATE products SET stock = stock - ? WHERE id = 2 AND stock >= ?", args: [n, n] });
    expect((await take(1)).rowsAffected).toBe(1);
    expect((await take(1)).rowsAffected).toBe(0);
    expect(await stock(2)).toBe(0);
  });
});

describe("cart checks", () => {
  const line = (o: object) => ({ id: 1, title: "Saree", stock: 3, size: "M", qty: 1, price: 100, image_url: "", ...o }) as never;
  it("reports out of stock, removed and too many", () => {
    expect(stockProblems([line({ stock: 0 })])[0]).toMatch(/out of stock/);
    expect(stockProblems([line({ gone: true })])[0]).toMatch(/no longer available/);
    expect(stockProblems([line({ qty: 4 })])[0]).toMatch(/Only 3/);
  });
  it("counts all sizes of one product together", () => {
    expect(stockProblems([line({ size: "M", qty: 2 }), line({ size: "L", qty: 2 })])).toHaveLength(1);
    expect(stockProblems([line({ size: "M", qty: 1 }), line({ size: "L", qty: 2 })])).toEqual([]);
  });
});

describe("order input validation", () => {
  it("merges the same product and size", () => {
    expect(validateOrderItems([{ id: 1, size: "M", qty: 1 }, { id: 1, size: "M", qty: 2 }])).toEqual({ items: [{ id: 1, size: "M", qty: 3 }], error: null });
  });
  it("rejects bad quantities, ids and empty carts", () => {
    expect(validateOrderItems([]).error).toBeTruthy();
    expect(validateOrderItems([{ id: 1, size: "", qty: 0 }]).error).toBeTruthy();
    expect(validateOrderItems([{ id: 1, size: "", qty: 21 }]).error).toBeTruthy();
    expect(validateOrderItems([{ id: 1.5, size: "", qty: 1 }]).error).toBeTruthy();
    expect(validateOrderItems([{ id: 1, size: "", qty: "2" }]).error).toBeTruthy();
    expect(validateOrderItems("nope").error).toBeTruthy();
  });
});

describe("cancellation and welcome voucher", () => {
  it("only Placed orders can be cancelled", () => {
    expect(canCancel("Placed")).toBe(true);
    for (const s of ["Confirmed", "Shipped", "Delivered", "Cancelled"]) expect(canCancel(s)).toBe(false);
  });
  it("discount never makes an order free", () => {
    expect(welcomeDiscount(500)).toBe(WELCOME_OFF);
    expect(welcomeDiscount(5)).toBe(4);
    expect(welcomeDiscount(1)).toBe(0);
  });
  it("voucher is for customers with no orders and respects the owner's switch", async () => {
    expect(await welcomeEligible(c, 7)).toBe(false);   // has an order
    expect(await welcomeEligible(c, 99)).toBe(true);   // never ordered
    await c.execute("INSERT INTO settings VALUES ('welcome_voucher', '0')");
    expect(await welcomeEligible(c, 99)).toBe(false);
  });
});

describe("shop settings switches", () => {
  it("Santa switch: anything but off means on, '0' or false means off", async () => {
    const { cleanSettings } = await import("@/lib/validate");
    expect(cleanSettings({}).santa_mascot).toBe("1");
    expect(cleanSettings({ santa_mascot: "1" }).santa_mascot).toBe("1");
    expect(cleanSettings({ santa_mascot: "0" }).santa_mascot).toBe("0");
    expect(cleanSettings({ santa_mascot: false }).santa_mascot).toBe("0");
  });
  it("Maveli switch is opt-in: only '1' or true turns it on", async () => {
    const { cleanSettings } = await import("@/lib/validate");
    expect(cleanSettings({}).maveli_mascot).toBe("0");
    expect(cleanSettings({ maveli_mascot: "0" }).maveli_mascot).toBe("0");
    expect(cleanSettings({ maveli_mascot: "1" }).maveli_mascot).toBe("1");
    expect(cleanSettings({ maveli_mascot: true }).maveli_mascot).toBe("1");
  });
});

describe("Reels switch and video links", () => {
  it("Reels switch defaults to ON and only '0' / false turns it off", async () => {
    const { cleanSettings } = await import("@/lib/validate");
    expect(cleanSettings({}).show_reels).toBe("1");
    expect(cleanSettings({ show_reels: "0" }).show_reels).toBe("0");
    expect(cleanSettings({ show_reels: false }).show_reels).toBe("0");
  });
  it("understands every kind of product video link", async () => {
    const { parseVideo } = await import("@/lib/video");
    expect(parseVideo("/api/videos/2")?.kind).toBe("file");
    expect(parseVideo("https://youtube.com/shorts/1L_8IFuact8?si=abc")?.kind).toBe("youtube");
    expect(parseVideo("https://example.com/a.mp4")?.kind).toBe("file");
    expect(parseVideo("http://insecure.example.com/a.mp4")).toBeNull();
    expect(parseVideo("https://example.com/page")).toBeNull();
  });
});
