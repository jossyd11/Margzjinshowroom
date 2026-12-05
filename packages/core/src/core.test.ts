import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  FileStore, createOrder, startPayment, confirmPayment, reconcilePending, updateOrderStatus, MockProvider, AppError,
  RemitaProvider, rrrGenerationHash, statusHash, parseMaybeJsonp, saveProductAdmin, type Store,
} from "./index";

let dir: string, store: Store, mock: MockProvider, providers: Record<string, any>;
const input = (over: any = {}) => ({
  items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 2 }], email: "ada@example.com", acceptTerms: true,
  address: { fullName: "Ada Obi", phone: "08031234567", line1: "12 Allen Ave", lga: "Ikeja", state: "Lagos" }, ...over,
});
const stockOf = async (sku: string) => (await store.getProduct("relaxed-fleece-jogger"))!.variants.find((v) => v.sku === sku)!.stock;
async function payFully(over: any = {}) {
  const o = await createOrder(store, input(over));
  const r = await startPayment(store, mock, o.id, "http://x/return");
  return { o, rrr: r.rrr };
}
// Runs against the local file store by default, and against the Firestore emulator when FIRESTORE_EMULATOR_HOST is set.
const useFirestore = !!process.env.FIRESTORE_EMULATOR_HOST;
beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "mz-"));
  if (useFirestore) {
    const project = process.env.GCLOUD_PROJECT ?? process.env.FIREBASE_PROJECT_ID ?? "margzjin-test";
    await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
    const { FirestoreStore } = await import("./firestore-store");
    const fs = new FirestoreStore(); await fs.seedIfEmpty(); store = fs;
  } else store = new FileStore(dir);
  mock = new MockProvider(dir, "http://localhost:3000"); providers = { mock };
});

describe("createOrder", () => {
  it("recomputes totals server-side from the database", async () => {
    const o = await createOrder(store, input(), new Date("2026-12-10")); // sale active (₦20,000), WELCOME10 not applied
    expect(o.status).toBe("pending");
    expect(o.lines[0]).toMatchObject({ unitPrice: 2000000, originalPrice: 2500000, discountPercent: 20, qty: 2 });
    expect(o.subtotal).toBe(4000000);
    expect(o.deliveryFee).toBe(250000); // Lagos
    expect(o.total).toBe(4250000);
  });
  it("applies a coupon", async () => {
    const o = await createOrder(store, input({ couponCode: "welcome10" }), new Date("2026-12-10"));
    expect(o.discount).toBe(400000); expect(o.total).toBe(3850000);
  });
  it("rejects tampered client prices and totals", async () => {
    await expect(createOrder(store, input({ total: 100 }))).rejects.toThrow(AppError);
    await expect(createOrder(store, input({ items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 1, price: 1 }] }))).rejects.toThrow(AppError);
  });
  it("rejects unknown coupon, unknown sku, too much stock", async () => {
    await expect(createOrder(store, input({ couponCode: "NOPE" }))).rejects.toMatchObject({ code: "coupon_invalid" });
    await expect(createOrder(store, input({ items: [{ productId: "relaxed-fleece-jogger", sku: "X", qty: 1 }] }))).rejects.toMatchObject({ code: "variant_not_found" });
    await expect(createOrder(store, input({ items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 10 }, { productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 5 }] }))).rejects.toMatchObject({ code: "out_of_stock" });
  });
  it("does not mix pre-order and in-stock items", async () => {
    await expect(createOrder(store, input({ items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 1 }, { productId: "tie-dye-fleece-jogger", sku: "PINK-M", qty: 1 }] }))).rejects.toMatchObject({ code: "mixed_cart" });
  });
  it("does not sell unpublished products", async () => {
    const p = (await store.getProduct("relaxed-fleece-jogger"))!; await store.saveProduct({ ...p, status: "draft" });
    await expect(createOrder(store, input())).rejects.toMatchObject({ code: "not_for_sale" });
  });
});

describe("payments", () => {
  it("never pays from the return page alone: pending gateway keeps order pending", async () => {
    const { o, rrr } = await payFully();
    const r = await confirmPayment(store, providers, { rrr });
    expect(r.result).toBe("pending"); expect((await store.getOrder(o.id))!.status).toBe("pending");
    expect(await stockOf("OLIV-M")).toBe(12);
  });
  it("confirms once, decrements stock once, duplicate confirmations are harmless", async () => {
    const { o, rrr } = await payFully();
    await mock.setState(rrr, "successful");
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => confirmPayment(store, providers, { orderId: o.id })));
    expect(rs.filter((r) => r.result === "paid")).toHaveLength(1);
    expect((await store.getOrder(o.id))!.status).toBe("paid");
    expect(await stockOf("OLIV-M")).toBe(10);
    const again = await confirmPayment(store, providers, { rrr });
    expect(again.result).toBe("already_paid"); expect(await stockOf("OLIV-M")).toBe(10);
  });
  it("flags amount mismatch and leaves the order pending", async () => {
    const { o, rrr } = await payFully();
    await mock.setState(rrr, "successful");
    const tampered = { ...mock, name: "mock", queryStatus: async (a: any) => ({ ...(await mock.queryStatus(a)), amount: 100 }) };
    const r = await confirmPayment(store, { mock: tampered as any }, { orderId: o.id });
    expect(r.result).toBe("flagged");
    const after = (await store.getOrder(o.id))!;
    expect(after.status).toBe("pending"); expect(after.flags.some((f) => f.startsWith("amount_mismatch"))).toBe(true);
    expect(await stockOf("OLIV-M")).toBe(12);
  });
  it("flags a reference mismatch", async () => {
    const { o, rrr } = await payFully(); await mock.setState(rrr, "successful");
    const bad = { name: "mock", queryStatus: async (a: any) => ({ ...(await mock.queryStatus(a)), reference: "OTHER" }) };
    expect((await confirmPayment(store, { mock: bad as any }, { orderId: o.id })).result).toBe("flagged");
  });
  it("rejects an RRR that belongs to another order", async () => {
    const a = await payFully(); const b = await payFully();
    await expect(confirmPayment(store, providers, { orderId: a.o.id, rrr: b.rrr })).rejects.toMatchObject({ code: "rrr_mismatch" });
  });
  it("stays pending when the gateway is down", async () => {
    const { o } = await payFully();
    const down = { name: "mock", queryStatus: async () => { throw new Error("ECONNRESET"); } };
    expect((await confirmPayment(store, { mock: down as any }, { orderId: o.id })).result).toBe("pending");
  });
  it("flags a second successful payment on a paid order", async () => {
    const { o, rrr } = await payFully(); await mock.setState(rrr, "successful"); await confirmPayment(store, providers, { orderId: o.id });
    const second = await startPayment(store, mock, o.id, "x").catch((e) => e);
    expect(second.code).toBe("not_pending"); // cannot even start a new one once paid
    // simulate a late success on an attempt that was in flight before the order got paid:
    const o2 = await payFully(); const r2 = await startPayment(store, mock, o2.o.id, "x");
    await mock.setState(o2.rrr, "successful"); await mock.setState(r2.rrr, "successful");
    await confirmPayment(store, providers, { orderId: o2.o.id });
    const final = (await store.getOrder(o2.o.id))!;
    expect(final.status).toBe("paid");
    expect(final.flags.some((f) => f.startsWith("duplicate_payment"))).toBe(true);
    expect(await stockOf("OLIV-M")).toBe(8); // two orders of 2, each decremented once
  });
  it("reconcile pays stuck orders and cancels abandoned ones", async () => {
    const stuck = await payFully(); await mock.setState(stuck.rrr, "successful");
    const abandoned = await payFully();
    const later = new Date(Date.now() + 25 * 3600_000);
    const r = await reconcilePending(store, providers, { minutes: 10, now: later });
    expect(r.paid).toBe(1); expect(r.cancelled).toBe(1);
    expect((await store.getOrder(stuck.o.id))!.status).toBe("paid");
    expect((await store.getOrder(abandoned.o.id))!.status).toBe("cancelled");
  });
  it("pre-order cap holds under concurrent payments", async () => {
    const p = (await store.getProduct("tie-dye-fleece-jogger"))!; p.preorder!.cap = 3; await store.saveProduct(p);
    const mk = async () => { const o = await createOrder(store, input({ items: [{ productId: p.id, sku: "PINK-M", qty: 1 }] })); const r = await startPayment(store, mock, o.id, "x"); await mock.setState(r.rrr, "successful"); return o; };
    const orders = await Promise.all([mk(), mk(), mk()]);
    await Promise.all(orders.map((o) => confirmPayment(store, providers, { orderId: o.id })));
    expect((await store.getProduct(p.id))!.preorder!.sold).toBe(3);
    await expect(createOrder(store, input({ items: [{ productId: p.id, sku: "PINK-M", qty: 1 }] }))).rejects.toMatchObject({ code: "preorder_cap" });
  });
});

describe("admin order flow", () => {
  it("follows the state machine, requires tracking, never allows paid, restocks on cancel", async () => {
    const { o, rrr } = await payFully(); await mock.setState(rrr, "successful"); await confirmPayment(store, providers, { orderId: o.id });
    await expect(updateOrderStatus(store, "admin", o.id, "paid")).rejects.toMatchObject({ code: "forbidden" });
    await expect(updateOrderStatus(store, "admin", o.id, "delivered")).rejects.toMatchObject({ code: "illegal_transition" });
    await updateOrderStatus(store, "admin", o.id, "processing");
    await expect(updateOrderStatus(store, "admin", o.id, "shipped")).rejects.toMatchObject({ code: "tracking_required" });
    const s = await updateOrderStatus(store, "admin", o.id, "shipped", { tracking: { carrier: "GIG", number: "123" } });
    expect(s.tracking?.number).toBe("123");
    expect((await store.listAudit()).length).toBeGreaterThan(0);
    const c = await payFully(); await mock.setState(c.rrr, "successful"); await confirmPayment(store, providers, { orderId: c.o.id });
    expect(await stockOf("OLIV-M")).toBe(8);
    await updateOrderStatus(store, "admin", c.o.id, "cancelled");
    expect(await stockOf("OLIV-M")).toBe(10);
  });
  it("blocks publishing a product without alt text", async () => {
    const p = (await store.getProduct("relaxed-fleece-jogger"))!;
    await expect(saveProductAdmin(store, "a", { ...p, mainImage: { ...p.mainImage, alt: " " } })).rejects.toMatchObject({ code: "cannot_publish" });
  });
});

describe("remita adapter", () => {
  it("signs requests with sha512 over the documented concatenation", () => {
    const expected = createHash("sha512").update("MSO100.00K").digest("hex");
    expect(rrrGenerationHash({ merchantId: "M", serviceTypeId: "S", orderId: "O", amount: "100.00", apiKey: "K" })).toBe(expected);
    expect(statusHash({ rrr: "R", apiKey: "K", merchantId: "M" })).not.toBe(statusHash({ rrr: "R", apiKey: "K", merchantId: "N" }));
  });
  it("parses JSONP", () => { expect(parseMaybeJsonp('jsonp ({"RRR":"123","statuscode":"025"})')).toEqual({ RRR: "123", statuscode: "025" }); expect(parseMaybeJsonp('{"a":1}')).toEqual({ a: 1 }); });
  it("creates checkout and converts kobo to naira at the edge, and parses status", async () => {
    const calls: any[] = [];
    const fetchImpl = (async (url: string, init?: any) => {
      calls.push({ url, init });
      return new Response(String(url).includes("paymentinit") ? 'jsonp ({"RRR":"280007","statuscode":"025"})' : '{"status":"00","amount":42500,"orderId":"REF1","RRR":"280007"}');
    }) as any;
    const p = new RemitaProvider({ apiBaseUrl: "https://api.example", checkoutBaseUrl: "https://remitademo.net", merchantId: "M", serviceTypeId: "S", apiKey: "K", fetchImpl });
    const order: any = { id: "O1", customer: { name: "A", email: "a@b.c", phone: "0803" } };
    const r = await p.createCheckout({ order, attempt: { reference: "REF1", amount: 4250000 } as any, returnUrl: "http://r" });
    expect(JSON.parse(calls[0].init.body).amount).toBe("42500.00");
    expect(r.rrr).toBe("280007"); expect(r.checkoutUrl).toContain("remitademo.net");
    const s = await p.queryStatus({ rrr: "280007", reference: "REF1", orderId: "O1" });
    expect(s).toMatchObject({ state: "successful", amount: 4250000, reference: "REF1" });
  });
});
