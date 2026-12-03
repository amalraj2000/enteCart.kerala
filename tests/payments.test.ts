import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type Client } from "@libsql/client";

const notifyNewOrder = vi.fn(async () => {});
const notifyStaffNewOrder = vi.fn(async () => {});
vi.mock("@/lib/notify", () => ({ notifyNewOrder }));
vi.mock("@/lib/notifications", () => ({ notifyStaffNewOrder }));
vi.mock("@/lib/razorpay", async (orig) => ({ ...(await orig<typeof import("@/lib/razorpay")>()), fetchPaymentInfo: vi.fn(async () => ({ method: "upi", detail: "test@upi", amount: 100 })) }));

const { markPaid, recordAttempt } = await import("@/lib/payments");
const { verifySignature, verifyWebhookSignature } = await import("@/lib/razorpay");

let c: Client;
beforeEach(async () => {
  vi.clearAllMocks();
  c = createClient({ url: ":memory:" });
  await c.executeMultiple(`
    CREATE TABLE orders (id INTEGER PRIMARY KEY, total REAL, payment_status TEXT, razorpay_payment_id TEXT);
    CREATE TABLE payments (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, razorpay_order_id TEXT UNIQUE, razorpay_payment_id TEXT, amount REAL, status TEXT,
      method TEXT DEFAULT '', method_detail TEXT DEFAULT '', paid_at TEXT);
    INSERT INTO orders (id, total, payment_status) VALUES (1, 499, 'Unpaid');
  `);
});

describe("Razorpay signatures", () => {
  it("accepts a correct checkout signature and rejects a wrong one", () => {
    process.env.RAZORPAY_KEY_SECRET = "secret123";
    const sig = createHmac("sha256", "secret123").update("order_1|pay_1").digest("hex");
    expect(verifySignature("order_1", "pay_1", sig)).toBe(true);
    expect(verifySignature("order_1", "pay_2", sig)).toBe(false);
    expect(verifySignature("order_1", "pay_1", "abc")).toBe(false);
  });
  it("verifies webhook bodies", () => {
    const body = '{"event":"payment.captured"}';
    const sig = createHmac("sha256", "whsec").update(body).digest("hex");
    expect(verifyWebhookSignature(body, sig, "whsec")).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, "whsec")).toBe(false);
    expect(verifyWebhookSignature(body, sig, "other")).toBe(false);
  });
});

describe("markPaid", () => {
  it("marks the order and payment Paid", async () => {
    await recordAttempt(c, 1, "order_A", 499);
    await markPaid(c, 1, "order_A", "pay_A");
    expect((await c.execute("SELECT payment_status, razorpay_payment_id FROM orders WHERE id = 1")).rows[0]).toMatchObject({ payment_status: "Paid", razorpay_payment_id: "pay_A" });
    expect((await c.execute("SELECT status, method FROM payments")).rows[0]).toMatchObject({ status: "Paid", method: "upi" });
  });
  it("is safe to call twice: one alert only", async () => {
    await recordAttempt(c, 1, "order_A", 499);
    await markPaid(c, 1, "order_A", "pay_A");
    await markPaid(c, 1, "order_A", "pay_A");
    expect(notifyNewOrder).toHaveBeenCalledTimes(1);
    expect(notifyStaffNewOrder).toHaveBeenCalledTimes(1);
    expect(Number((await c.execute("SELECT COUNT(*) n FROM payments")).rows[0].n)).toBe(1);
  });
  it("records a payment even when no attempt row exists (webhook first)", async () => {
    await markPaid(c, 1, "order_W", "pay_W");
    expect((await c.execute("SELECT status, amount FROM payments")).rows[0]).toMatchObject({ status: "Paid", amount: 499 });
  });
  it("does not re-open a refunded order", async () => {
    await c.execute("UPDATE orders SET payment_status = 'Refunded'");
    await markPaid(c, 1, "order_R", "pay_R");
    expect((await c.execute("SELECT payment_status FROM orders")).rows[0].payment_status).toBe("Refunded");
    expect(notifyNewOrder).not.toHaveBeenCalled();
  });
});
