import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  CreateOrderInputSchema, activePrice, discountPercent, percentOf,
  type Order, type OrderLine, type Coupon, type Product,
} from "@margzjin/shared";
import type { Store } from "./store";
import { AppError } from "./errors";

export function newReference(now = new Date()): string {
  return `MZ${now.getTime().toString(36).toUpperCase()}${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function computeCoupon(coupon: Coupon | undefined, subtotal: number, now: Date): { discount: number; code?: string } {
  if (!coupon) return { discount: 0 };
  if (!coupon.active) throw new AppError("coupon_invalid", "This coupon is not active");
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) < now.getTime()) throw new AppError("coupon_expired", "This coupon has expired");
  if (coupon.maxUses != null && coupon.used >= coupon.maxUses) throw new AppError("coupon_used_up", "This coupon has been fully used");
  if (coupon.minSubtotal && subtotal < coupon.minSubtotal) throw new AppError("coupon_min", "Your order is below this coupon's minimum");
  const raw = coupon.percent ? percentOf(subtotal, coupon.percent) : (coupon.fixed ?? 0);
  return { discount: Math.min(raw, subtotal), code: coupon.code };
}

export interface Pricing {
  lines: OrderLine[]; subtotal: number; discount: number; couponCode?: string; deliveryFee: number | null; total: number;
  isPreorder: boolean; shipDate?: string;
}
type Item = { productId: string; sku: string; qty: number };

/** Shared by quote and createOrder so the cart preview and the order can never disagree. */
export async function priceCart(store: Store, items: Item[], couponCodeRaw: string | undefined, state: string | undefined, now: Date): Promise<Pricing> {
  const want = new Map<string, Item>();
  for (const it of items) {
    const k = `${it.productId}|${it.sku}`;
    const e = want.get(k);
    if (e) e.qty += it.qty; else want.set(k, { ...it });
  }
  const products = new Map<string, Product>();
  const lines: OrderLine[] = [];
  const preorderQty = new Map<string, number>();
  for (const w of want.values()) {
    let p = products.get(w.productId);
    if (!p) { p = await store.getProduct(w.productId); if (p) products.set(p.id, p); }
    if (!p) throw new AppError("product_not_found", "An item in your cart is no longer available");
    if (p.status !== "published" && p.status !== "preorder") throw new AppError("not_for_sale", `${p.name} is not available for purchase`);
    const v = p.variants.find((x) => x.sku === w.sku);
    if (!v) throw new AppError("variant_not_found", `${p.name}: that size/color no longer exists`);
    const pre = p.status === "preorder";
    if (pre) {
      if (!p.preorder) throw new AppError("not_for_sale", `${p.name} is not available for purchase`);
      const q = (preorderQty.get(p.id) ?? 0) + w.qty; preorderQty.set(p.id, q);
      if (p.preorder.sold + q > p.preorder.cap) throw new AppError("preorder_cap", `${p.name}: pre-order limit reached`, 409);
    } else if (v.stock < w.qty) {
      throw new AppError("out_of_stock", `${p.name} (${v.color}, ${v.size}): only ${v.stock} left`, 409);
    }
    lines.push({
      productId: p.id, sku: v.sku, name: p.name, color: v.color, size: v.size, qty: w.qty,
      unitPrice: activePrice(v, now), originalPrice: v.price, discountPercent: discountPercent(v, now),
      image: p.mainImage, preorder: pre,
    });
  }
  const anyPre = lines.some((l) => l.preorder);
  if (anyPre && lines.some((l) => !l.preorder)) throw new AppError("mixed_cart", "Pre-order items must be bought in a separate order from in-stock items");
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  let coupon: Coupon | undefined;
  const couponCode = couponCodeRaw?.trim().toUpperCase();
  if (couponCode) {
    coupon = await store.getCoupon(couponCode);
    if (!coupon) throw new AppError("coupon_invalid", "Coupon code not recognised");
  }
  const { discount, code } = computeCoupon(coupon, subtotal, now);
  const fees = await store.getDeliveryFees();
  const deliveryFee = state ? (fees[state] ?? null) : null;
  if (state && deliveryFee == null) throw new AppError("no_delivery", "We do not deliver to that state yet");
  const shipDates = [...products.values()].filter((p) => p.status === "preorder").map((p) => p.preorder!.shipDate).sort();
  return {
    lines, subtotal, discount, ...(code ? { couponCode: code } : {}), deliveryFee,
    total: subtotal - discount + (deliveryFee ?? 0), isPreorder: anyPre, ...(anyPre ? { shipDate: shipDates[shipDates.length - 1] } : {}),
  };
}

const QuoteSchema = z.object({
  items: z.array(z.object({ sku: z.string(), productId: z.string(), qty: z.number().int().min(1).max(10) })).max(20),
  couponCode: z.string().max(40).optional(), state: z.string().max(40).optional(),
});
export async function quoteCart(store: Store, raw: unknown, now = new Date()): Promise<Pricing> {
  const q = QuoteSchema.safeParse(raw);
  if (!q.success) throw new AppError("invalid_input", "Bad cart");
  if (q.data.items.length === 0) return { lines: [], subtotal: 0, discount: 0, deliveryFee: null, total: 0, isPreorder: false };
  return priceCart(store, q.data.items, q.data.couponCode, q.data.state, now);
}

/**
 * Creates a `pending` order. Prices, discounts, delivery and totals are ALL recomputed here from the
 * database. The input schema is strict, so any client-supplied price/total field is rejected.
 */
export async function createOrder(store: Store, raw: unknown, now = new Date()): Promise<Order> {
  const parsed = CreateOrderInputSchema.safeParse(raw);
  if (!parsed.success) throw new AppError("invalid_input", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const input = parsed.data;
  const pr = await priceCart(store, input.items, input.couponCode, input.address.state, now);
  const iso = now.toISOString();
  const order: Order = {
    id: newReference(now), status: "pending", createdAt: iso, updatedAt: iso,
    customer: { name: input.address.fullName, email: input.email, phone: input.address.phone },
    address: input.address, lines: pr.lines, subtotal: pr.subtotal, discount: pr.discount,
    ...(pr.couponCode ? { couponCode: pr.couponCode } : {}), deliveryFee: pr.deliveryFee as number, total: pr.total, currency: "NGN",
    isPreorder: pr.isPreorder, ...(pr.shipDate ? { shipDate: pr.shipDate } : {}),
    newsletterOptIn: !!input.newsletterOptIn, attempts: [], flags: [],
    history: [{ status: "pending", at: iso, by: "system", note: "Order created" }],
  };
  await store.transact(async (tx) => { tx.putOrder(order); });
  return order;
}
