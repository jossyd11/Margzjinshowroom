import { randomUUID } from "node:crypto";
import type { Order, PaymentAttempt } from "@margzjin/shared";
import type { Store } from "./store";
import type { PaymentProvider } from "./providers";
import { AppError } from "./errors";
import { sendEmail, orderEmail } from "./email";
import { custKey } from "./orders";
import { releaseHold } from "./drops";

const nowIso = () => new Date().toISOString();

/** Creates an attempt, asks the gateway for an RRR, and returns the hosted checkout URL. */
export async function startPayment(store: Store, provider: PaymentProvider, orderId: string, returnUrl: string) {
  const order = await store.getOrder(orderId);
  if (!order) throw new AppError("order_not_found", "Order not found", 404);
  if (order.status !== "pending") throw new AppError("not_pending", "This order is no longer awaiting payment", 409);
  const t = nowIso();
  const attempt: PaymentAttempt = {
    id: randomUUID(), provider: provider.name, reference: `${order.id}A${order.attempts.length + 1}`,
    amount: order.total, status: "created", createdAt: t, updatedAt: t,
  };
  await store.transact(async (tx) => {
    const o = (await tx.getOrder(orderId))!;
    o.attempts.push(attempt); o.updatedAt = t; tx.putOrder(o);
  });
  try {
    const { rrr, checkoutUrl } = await provider.createCheckout({ order, attempt, returnUrl });
    await store.transact(async (tx) => {
      const o = (await tx.getOrder(orderId))!;
      const a = o.attempts.find((x) => x.id === attempt.id)!;
      a.rrr = rrr; a.checkoutUrl = checkoutUrl; a.status = "pending"; a.updatedAt = nowIso();
      tx.putOrder(o);
    });
    return { rrr, checkoutUrl, orderId };
  } catch (e) {
    await store.transact(async (tx) => {
      const o = (await tx.getOrder(orderId))!;
      const a = o.attempts.find((x) => x.id === attempt.id)!;
      a.status = "failed"; a.updatedAt = nowIso(); tx.putOrder(o);
    });
    console.error("[payments] createCheckout failed:", (e as Error).message);
    throw new AppError("gateway_error", "We could not start the payment. Please try again.", 502);
  }
}

export type MarkPaidResult = "paid" | "already_paid" | "duplicate_flagged" | "paid_after_cancel";

/**
 * Atomically: pending -> paid, decrement stock (or pre-order pool) exactly once, redeem coupon.
 * Safe to call repeatedly. Called ONLY after a gateway status check matched reference and amount.
 */
export async function markPaid(store: Store, orderId: string, attemptId: string): Promise<MarkPaidResult> {
  return store.transact(async (tx) => {
    const o = await tx.getOrder(orderId);
    if (!o) throw new AppError("order_not_found", "Order not found", 404);
    const a = o.attempts.find((x) => x.id === attemptId);
    if (!a) throw new AppError("attempt_not_found", "Attempt not found", 404);
    const t = nowIso();
    if (o.status !== "pending") {
      if (a.status === "successful") return "already_paid"; // same confirmation again: harmless
      a.status = "successful"; a.updatedAt = t;
      const alreadyPaid = o.attempts.some((x) => x.id !== a.id && x.status === "successful");
      if (alreadyPaid || o.paidAt) {
        o.flags.push(`duplicate_payment:${a.reference}`);
        o.history.push({ status: o.status, at: t, by: "system", note: `Duplicate payment ${a.reference}; flagged for refund` });
        o.updatedAt = t; tx.putOrder(o); return "duplicate_flagged";
      }
      o.flags.push(`paid_after_${o.status}:${a.reference}`);
      o.history.push({ status: o.status, at: t, by: "system", note: `Payment ${a.reference} received on a ${o.status} order; refund needed` });
      o.updatedAt = t; tx.putOrder(o); return "paid_after_cancel";
    }
    // reads first
    const products = new Map<string, NonNullable<Awaited<ReturnType<typeof tx.getProduct>>>>();
    for (const l of o.lines) if (!products.has(l.productId)) { const p = await tx.getProduct(l.productId); if (p) products.set(p.id, p); }
    const coupon = o.couponCode ? await tx.getCoupon(o.couponCode) : undefined;
    const drops = new Map<string, NonNullable<Awaited<ReturnType<typeof tx.getDrop>>>>();
    for (const l of o.lines) if (l.dropId && !drops.has(l.dropId)) { const d = await tx.getDrop(l.dropId); if (d) drops.set(d.id, d); }
    // writes
    for (const l of o.lines) {
      if (l.dropId) {
        // Units were reserved when the order was created. If the hold lapsed, try to take them again.
        const d = drops.get(l.dropId);
        if (o.holdReleased) {
          if (d && d.unitsLeft >= l.qty) { d.unitsLeft -= l.qty; d.perCustomer[custKey(o.customer.email)] = (d.perCustomer[custKey(o.customer.email)] ?? 0) + l.qty; }
          else o.flags.push(`stock_shortage:${l.sku}`);
        }
        tx.addMovement({ id: randomUUID(), sku: l.sku, productId: l.productId, delta: -l.qty, reason: "drop_sale", orderId: o.id, at: t });
        continue;
      }
      const p = products.get(l.productId);
      if (!p) { o.flags.push(`missing_product:${l.productId}`); continue; }
      if (l.preorder && p.preorder) {
        if (p.preorder.sold + l.qty > p.preorder.cap) o.flags.push(`preorder_over_cap:${l.sku}`);
        p.preorder.sold += l.qty;
      } else {
        const v = p.variants.find((x) => x.sku === l.sku);
        if (!v) { o.flags.push(`missing_variant:${l.sku}`); continue; }
        if (v.stock < l.qty) { o.flags.push(`stock_shortage:${l.sku}`); v.stock = 0; } else v.stock -= l.qty;
      }
      p.updatedAt = t;
      tx.addMovement({ id: randomUUID(), sku: l.sku, productId: l.productId, delta: -l.qty, reason: "sale", orderId: o.id, at: t });
    }
    for (const p of products.values()) tx.putProduct(p);
    for (const d of drops.values()) tx.putDrop(d);
    if (o.holdReleased) o.holdReleased = false;
    delete o.holdExpiresAt;
    if (coupon) { coupon.used += 1; tx.putCoupon(coupon); }
    a.status = "successful"; a.updatedAt = t;
    o.status = "paid"; o.paidAt = t; o.updatedAt = t;
    o.history.push({ status: "paid", at: t, by: "system", note: `Verified payment ${a.reference}${a.rrr ? ` (RRR ${a.rrr})` : ""}` });
    tx.putOrder(o);
    return "paid";
  });
}

export interface ConfirmOutcome { orderId: string; status: Order["status"]; result: "paid" | "already_paid" | "pending" | "failed" | "flagged"; message: string }

async function flag(store: Store, orderId: string, flagName: string, note: string) {
  await store.transact(async (tx) => {
    const o = await tx.getOrder(orderId); if (!o) return;
    if (!o.flags.includes(flagName)) {
      o.flags.push(flagName, "needs_review");
      o.history.push({ status: o.status, at: nowIso(), by: "system", note }); o.updatedAt = nowIso(); tx.putOrder(o);
    }
  });
}

/**
 * The ONLY path that can mark an order paid. Queries the gateway, then checks the reference and the
 * amount against what we stored. Anything off leaves the order pending and flags it.
 */
export async function confirmPayment(
  store: Store, providers: Record<string, PaymentProvider>, input: { orderId?: string; rrr?: string },
): Promise<ConfirmOutcome> {
  let order = input.orderId ? await store.getOrder(input.orderId) : undefined;
  if (input.rrr) {
    const byRrr = await store.getOrderByRrr(input.rrr);
    if (order && byRrr && byRrr.id !== order.id) throw new AppError("rrr_mismatch", "That RRR belongs to a different order", 400);
    order = order ?? byRrr;
  }
  if (!order) throw new AppError("order_not_found", "Order not found", 404);
  const orderId = order.id;

  // Only attempts still in flight are queried. On an already-paid order this is how a second
  // successful payment is detected and flagged for refund.
  const candidates = order.attempts.filter((x) => x.rrr && (x.status === "pending" || x.status === "created")).reverse();
  if (candidates.length === 0) {
    const paid = order.attempts.some((x) => x.status === "successful");
    return { orderId, status: order.status, result: paid ? "already_paid" : "pending", message: paid ? `Order is ${order.status}` : "No payment in progress" };
  }

  let sawPending = false, sawFailed = false;
  let outcome: ConfirmOutcome | undefined;
  for (const a of candidates) {
    const provider = providers[a.provider];
    if (!provider) continue;
    let st;
    try { st = await provider.queryStatus({ rrr: a.rrr, reference: a.reference, orderId }); }
    catch (e) { console.error("[payments] status check failed:", (e as Error).message); sawPending = true; continue; } // gateway down: stay pending, job retries
    if (st.state === "pending") { sawPending = true; continue; }
    if (st.state === "failed") {
      sawFailed = true;
      await store.transact(async (tx) => { const o = (await tx.getOrder(orderId))!; const x = o.attempts.find((y) => y.id === a.id)!; if (x.status !== "successful") { x.status = "failed"; x.updatedAt = nowIso(); tx.putOrder(o); } });
      continue;
    }
    // successful: verify reference and amount
    if (st.reference !== a.reference) {
      await flag(store, orderId, `reference_mismatch:${a.reference}`, `Gateway reference ${st.reference} != ${a.reference}`);
      outcome ??= { orderId, status: (await store.getOrder(orderId))!.status, result: "flagged", message: "Payment reference mismatch; under review" };
      continue;
    }
    if (st.amount !== a.amount || a.amount !== order.total) {
      await flag(store, orderId, `amount_mismatch:${a.reference}`, `Gateway amount ${st.amount} != expected ${a.amount}`);
      outcome ??= { orderId, status: (await store.getOrder(orderId))!.status, result: "flagged", message: "Payment amount mismatch; under review" };
      continue;
    }
    const r = await markPaid(store, orderId, a.id);
    if (r === "paid") {
      const fresh = (await store.getOrder(orderId))!;
      await sendEmail(orderEmail(fresh, "confirmation"));
      outcome = { orderId, status: "paid", result: "paid", message: "Payment confirmed" };
    } else outcome ??= { orderId, status: (await store.getOrder(orderId))!.status, result: r === "already_paid" ? "already_paid" : "flagged", message: r };
    // keep going: any other in-flight attempt that also succeeded is flagged as a duplicate
  }
  if (outcome) return outcome;
  return sawPending
    ? { orderId, status: "pending", result: "pending", message: "Waiting for payment confirmation" }
    : { orderId, status: "pending", result: sawFailed ? "failed" : "pending", message: sawFailed ? "Payment was not successful" : "No payment yet" };
}

/** Scheduled/HTTP job: re-check pending orders older than `minutes`; cancel abandoned ones after `abandonHours`. */
export async function reconcilePending(
  store: Store, providers: Record<string, PaymentProvider>,
  opts: { minutes: number; abandonHours?: number; now?: Date } = { minutes: 10 },
) {
  const now = opts.now ?? new Date();
  const out = { checked: 0, paid: 0, flagged: 0, cancelled: 0, errors: 0 };
  for (const o of await store.listPendingOrders()) {
    if (o.status !== "pending") continue;
    if (now.getTime() - Date.parse(o.createdAt) < opts.minutes * 60_000) continue;
    out.checked++;
    try {
      const r = await confirmPayment(store, providers, { orderId: o.id });
      if (r.result === "paid") out.paid++;
      else if (r.result === "flagged") out.flagged++;
      else if (r.status === "pending" && now.getTime() - Date.parse(o.createdAt) > (opts.abandonHours ?? 24) * 3_600_000) {
        await store.transact(async (tx) => {
          const x = (await tx.getOrder(o.id))!;
          if (x.status !== "pending") return;
          await releaseHold(tx, x);
          x.status = "cancelled"; x.updatedAt = now.toISOString();
          x.attempts.forEach((a) => { if (a.status !== "successful") a.status = "expired"; });
          x.history.push({ status: "cancelled", at: x.updatedAt, by: "system", note: "Unpaid after reconcile window" }); tx.putOrder(x);
        });
        out.cancelled++;
      }
    } catch (e) { out.errors++; console.error("[reconcile]", o.id, (e as Error).message); }
  }
  return out;
}
