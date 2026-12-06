import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { FileStore, MockProvider, createOrder, startPayment, confirmPayment, saveDropAdmin, releaseExpiredHolds, dropState, sendDropNotifications, updateOrderStatus, type Store } from "./index";

let store: Store, mock: MockProvider, providers: Record<string, any>;
const useFirestore = !!process.env.FIRESTORE_EMULATOR_HOST;
const H = 3600_000;
const addr = { fullName: "Ada Obi", phone: "08031234567", line1: "12 Allen Ave", lga: "Ikeja", state: "Lagos" };
const order = (email: string, qty = 1, now = new Date()) => createOrder(store, { items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty }], email, address: addr, acceptTerms: true }, now);

async function openDrop(units = 5, max = 2) {
  const p = (await store.getProduct("relaxed-fleece-jogger"))!;
  await store.saveProduct({ ...p, status: "limited_drop" });
  const now = Date.now();
  return saveDropAdmin(store, "t", { id: "d1", productId: p.id, startAt: new Date(now - H).toISOString(), endAt: new Date(now + H).toISOString(), totalUnits: units, maxPerCustomer: max });
}
beforeEach(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mzd-"));
  if (useFirestore) {
    const project = process.env.GCLOUD_PROJECT ?? process.env.FIREBASE_PROJECT_ID ?? "margzjin-test";
    await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
    const { FirestoreStore } = await import("./firestore-store"); const fs = new FirestoreStore(); await fs.seedIfEmpty(); store = fs;
  } else store = new FileStore(dir);
  mock = new MockProvider(dir, "http://x"); providers = { mock };
});

describe("limited drops", () => {
  it("enforces the start and end time on the server", async () => {
    await openDrop();
    await expect(order("a@b.co", 1, new Date(Date.now() - 2 * H))).rejects.toMatchObject({ code: "drop_not_started" });
    await expect(order("a@b.co", 1, new Date(Date.now() + 2 * H))).rejects.toMatchObject({ code: "drop_ended" });
    expect((await order("a@b.co")).holdExpiresAt).toBeTruthy();
  });
  it("enforces the per-customer limit (by email, case-insensitive)", async () => {
    await openDrop(10, 2);
    await order("buyer@x.com", 2);
    await expect(order("BUYER@x.com", 1)).rejects.toMatchObject({ code: "drop_limit" });
    await order("other@x.com", 1);
  });
  it("cannot oversell: a burst of buyers never gets more than the units, and the last unit sells once", async () => {
    await openDrop(5, 1);
    const burst = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => order(`u${i}@x.com`)));
    let sold = burst.filter((r) => r.status === "fulfilled").length;
    expect(sold).toBeLessThanOrEqual(5);
    for (let i = 100; sold < 5 && i < 140; i++) { try { await order(`u${i}@x.com`); sold++; } catch { /* retry on contention */ } }
    expect(sold).toBe(5);
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(0);
    await expect(order("late@x.com")).rejects.toMatchObject({ code: "drop_sold_out" });
  });
  it("releases an expired hold, and a late payment re-acquires units if still available", async () => {
    await openDrop(1, 1);
    const o = await order("a@b.co"); const r = await startPayment(store, mock, o.id, "x");
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(0);
    expect(await releaseExpiredHolds(store, providers, new Date(Date.now() + 11 * 60_000))).toBe(1);
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(1);
    await mock.setState(r.rrr, "successful");
    expect((await confirmPayment(store, providers, { orderId: o.id })).result).toBe("paid");
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(0);
    expect((await store.getOrder(o.id))!.flags).toEqual([]);
  });
  it("flags stock shortage when the hold lapsed and someone else took the unit", async () => {
    await openDrop(1, 1);
    const o = await order("a@b.co"); const r = await startPayment(store, mock, o.id, "x");
    await releaseExpiredHolds(store, providers, new Date(Date.now() + 11 * 60_000));
    await order("b@b.co"); // takes the released unit
    await mock.setState(r.rrr, "successful");
    await confirmPayment(store, providers, { orderId: o.id });
    expect((await store.getOrder(o.id))!.flags.some((f) => f.startsWith("stock_shortage"))).toBe(true);
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(0);
  });
  it("a paid hold is never released; cancelling a paid drop order restocks", async () => {
    await openDrop(2, 2);
    const o = await order("a@b.co", 2); const r = await startPayment(store, mock, o.id, "x"); await mock.setState(r.rrr, "successful");
    await confirmPayment(store, providers, { orderId: o.id });
    expect(await releaseExpiredHolds(store, providers, new Date(Date.now() + 99 * 60_000))).toBe(0);
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(0);
    await updateOrderStatus(store, "admin", o.id, "cancelled");
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(2);
  });
  it("cancelling an unpaid order frees its hold", async () => {
    await openDrop(1, 1); const o = await order("a@b.co");
    await updateOrderStatus(store, "admin", o.id, "cancelled");
    expect((await store.getDrop("d1"))!.unitsLeft).toBe(1);
  });
  it("kill switches stop drops and pre-orders", async () => {
    await openDrop(); await store.setFlags({ preorders: false, drops: false });
    await expect(order("a@b.co")).rejects.toMatchObject({ code: "drops_off" });
    await expect(createOrder(store, { items: [{ productId: "tie-dye-fleece-jogger", sku: "PINK-M", qty: 1 }], email: "a@b.co", address: addr, acceptTerms: true })).rejects.toMatchObject({ code: "preorders_off" });
  });
  it("reports server-side phase and notifies waiting customers once", async () => {
    const d = await openDrop(1, 1);
    expect(dropState(d).phase).toBe("live"); expect(dropState(d, new Date(Date.now() - 2 * H)).phase).toBe("upcoming"); expect(dropState({ ...d, unitsLeft: 0 }).phase).toBe("sold_out");
    await store.addDropNotify("d1", "Fan@X.com"); expect((await store.addDropNotify("d1", "fan@x.com")).created).toBe(false);
    expect(await sendDropNotifications(store, "http://site")).toBe(1);
    expect(await sendDropNotifications(store, "http://site")).toBe(0);
  });
});
