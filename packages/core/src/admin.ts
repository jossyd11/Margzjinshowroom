import {
  ProductSchema, publishBlockers, assertTransition, type Order, type OrderStatus, type Product, type Coupon,
} from "@margzjin/shared";
import type { Store } from "./store";
import type { PaymentProvider } from "./providers";
import { AppError } from "./errors";
import { sendEmail, orderEmail } from "./email";
import { custKey } from "./orders";
import { releaseHold } from "./drops";
import { randomUUID } from "node:crypto";

export async function saveProductAdmin(store: Store, actor: string, raw: unknown): Promise<Product> {
  const parsed = ProductSchema.safeParse(raw);
  if (!parsed.success) throw new AppError("invalid_input", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const p = { ...parsed.data, updatedAt: new Date().toISOString() };
  if (p.status === "published" || p.status === "preorder") {
    const b = publishBlockers(p);
    if (b.length) throw new AppError("cannot_publish", b.join("; "));
  }
  if (p.status === "preorder" && !p.preorder) throw new AppError("invalid_input", "Pre-order products need a cap and ship date");
  for (const v of p.variants) {
    if (v.salePrice != null && v.salePrice >= v.price) throw new AppError("invalid_input", `${v.sku}: sale price must be below price`);
  }
  await store.saveProduct(p);
  await store.addAudit({ actor, action: "product.save", target: p.id, detail: { status: p.status } });
  return p;
}

export async function saveCouponAdmin(store: Store, actor: string, c: Coupon) {
  if (!/^[A-Z0-9_-]{3,40}$/.test(c.code)) throw new AppError("invalid_input", "Coupon code: 3-40 letters, digits, - or _");
  if (!c.percent && !c.fixed) throw new AppError("invalid_input", "Set a percent or fixed amount");
  if (c.percent && (c.percent < 1 || c.percent > 90)) throw new AppError("invalid_input", "Percent must be 1-90");
  await store.saveCoupon(c);
  await store.addAudit({ actor, action: "coupon.save", target: c.code });
}

/** Admin status change through the state machine. Admins can never set `paid` (only verified payments can). */
export async function updateOrderStatus(
  store: Store, actor: string, orderId: string, to: OrderStatus,
  extra: { tracking?: Order["tracking"]; note?: string } = {},
): Promise<Order> {
  if (to === "paid") throw new AppError("forbidden", "Orders become paid only through a verified payment", 403);
  const result = await store.transact(async (tx) => {
    const o = await tx.getOrder(orderId);
    if (!o) throw new AppError("order_not_found", "Order not found", 404);
    try { assertTransition(o.status, to); } catch (e) { throw new AppError("illegal_transition", (e as Error).message, 409); }
    if (to === "shipped" && !(extra.tracking?.carrier && extra.tracking?.number) && !o.tracking) throw new AppError("tracking_required", "Add courier and tracking number before shipping");
    const t = new Date().toISOString();
    const from = o.status;
    // Put stock back when a paid-but-unshipped order is cancelled or refunded.
    if ((to === "cancelled" || to === "refunded") && (from === "paid" || from === "processing")) {
      const seen = new Map<string, Product>();
      for (const l of o.lines) {
        if (l.dropId) {
          const d = await tx.getDrop(l.dropId);
          if (d) { d.unitsLeft += l.qty; const k = custKey(o.customer.email); d.perCustomer[k] = Math.max(0, (d.perCustomer[k] ?? 0) - l.qty); tx.putDrop(d); }
          tx.addMovement({ id: randomUUID(), sku: l.sku, productId: l.productId, delta: l.qty, reason: `restock:${to}`, orderId: o.id, at: t });
          continue;
        }
        let p = seen.get(l.productId) ?? (await tx.getProduct(l.productId));
        if (!p) continue; seen.set(p.id, p);
        if (l.preorder && p.preorder) p.preorder.sold = Math.max(0, p.preorder.sold - l.qty);
        else { const v = p.variants.find((x) => x.sku === l.sku); if (v) v.stock += l.qty; }
        tx.addMovement({ id: randomUUID(), sku: l.sku, productId: l.productId, delta: l.qty, reason: `restock:${to}`, orderId: o.id, at: t });
      }
      for (const p of seen.values()) tx.putProduct(p);
    }
    if (from === "pending" && to === "cancelled") await releaseHold(tx, o);
    o.status = to; o.updatedAt = t;
    if (extra.tracking) o.tracking = extra.tracking;
    o.history.push({ status: to, at: t, by: actor, ...(extra.note ? { note: extra.note } : {}) });
    tx.putOrder(o);
    return o;
  });
  await store.addAudit({ actor, action: "order.status", target: orderId, detail: { to, note: extra.note } });
  if (to === "shipped") await sendEmail(orderEmail(result, "shipped"));
  if (to === "delivered") await sendEmail(orderEmail(result, "delivered"));
  return result;
}

/** Refund through the gateway that took the money (manual for Remita), then move the order to `refunded`. */
export async function refundOrder(store: Store, providers: Record<string, PaymentProvider>, actor: string, orderId: string, note?: string) {
  const o = await store.getOrder(orderId);
  if (!o) throw new AppError("order_not_found", "Order not found", 404);
  const a = o.attempts.find((x) => x.status === "successful");
  if (!a) throw new AppError("no_payment", "This order has no verified payment to refund", 409);
  const provider = providers[a.provider];
  if (!provider) throw new AppError("no_provider", `No adapter for ${a.provider}`);
  const r = await provider.refund({ order: o, attempt: a, amount: a.amount });
  const updated = await updateOrderStatus(store, actor, orderId, "refunded", { note: `${r.note}${note ? ` | ${note}` : ""}` });
  return { order: updated, manual: r.manual, note: r.note };
}

export async function clearFlags(store: Store, actor: string, orderId: string) {
  await store.transact(async (tx) => {
    const o = await tx.getOrder(orderId); if (!o) throw new AppError("order_not_found", "Order not found", 404);
    o.flags = []; o.history.push({ status: o.status, at: new Date().toISOString(), by: actor, note: "Flags reviewed and cleared" }); tx.putOrder(o);
  });
  await store.addAudit({ actor, action: "order.clear_flags", target: orderId });
}
