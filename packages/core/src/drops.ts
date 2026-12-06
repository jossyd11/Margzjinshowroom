import { z } from "zod";
import type { Drop, Order } from "@margzjin/shared";
import type { Store, Tx } from "./store";
import type { PaymentProvider } from "./providers";
import { AppError } from "./errors";
import { custKey } from "./orders";
import { confirmPayment } from "./payments";
import { sendEmail } from "./email";

/** Give an unpaid order's reserved units back to the drop (inside a transaction). Idempotent. */
export async function releaseHold(tx: Tx, o: Order): Promise<boolean> {
  if (o.holdReleased || !o.lines.some((l) => l.dropId)) return false;
  const key = custKey(o.customer.email);
  const byDrop = new Map<string, number>();
  for (const l of o.lines) if (l.dropId) byDrop.set(l.dropId, (byDrop.get(l.dropId) ?? 0) + l.qty);
  for (const [id, q] of byDrop) {
    const d = await tx.getDrop(id); if (!d) continue;
    d.unitsLeft = Math.min(d.totalUnits, d.unitsLeft + q); d.perCustomer[key] = Math.max(0, (d.perCustomer[key] ?? 0) - q); tx.putDrop(d);
  }
  o.holdReleased = true;
  return true;
}

const DropInput = z.object({
  id: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/), productId: z.string().min(1),
  startAt: z.string().refine((s) => !Number.isNaN(Date.parse(s))), endAt: z.string().refine((s) => !Number.isNaN(Date.parse(s))),
  totalUnits: z.number().int().min(1).max(100000), maxPerCustomer: z.number().int().min(1).max(20),
});
/** Create or update a drop. Editing totalUnits keeps already-reserved units: unitsLeft moves by the same delta. */
export async function saveDropAdmin(store: Store, actor: string, raw: unknown): Promise<Drop> {
  const p = DropInput.safeParse(raw);
  if (!p.success) throw new AppError("invalid_input", p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const i = p.data;
  if (Date.parse(i.endAt) <= Date.parse(i.startAt)) throw new AppError("invalid_input", "End must be after start");
  if (!(await store.getProduct(i.productId))) throw new AppError("invalid_input", "Product not found");
  const existing = await store.getDrop(i.id);
  const drop: Drop = existing
    ? { ...existing, ...i, unitsLeft: Math.max(0, existing.unitsLeft + (i.totalUnits - existing.totalUnits)) }
    : { ...i, unitsLeft: i.totalUnits, perCustomer: {} };
  await store.saveDrop(drop);
  await store.addAudit({ actor, action: "drop.save", target: drop.id, detail: { units: drop.totalUnits } });
  return drop;
}

export type DropPhase = "upcoming" | "live" | "ended" | "sold_out";
/** Server-time snapshot for countdowns: the browser compares `now` with its own clock to get an offset. */
export function dropState(d: Drop, now = new Date()) {
  const t = now.getTime();
  const phase: DropPhase = t < Date.parse(d.startAt) ? "upcoming" : t >= Date.parse(d.endAt) ? "ended" : d.unitsLeft <= 0 ? "sold_out" : "live";
  return { now: now.toISOString(), phase, startAt: d.startAt, endAt: d.endAt, unitsLeft: d.unitsLeft, totalUnits: d.totalUnits, maxPerCustomer: d.maxPerCustomer };
}

/**
 * Release units held by unpaid orders whose hold timer has run out. Each order is verified with the gateway
 * first, so a customer who paid but closed the tab keeps the units.
 */
export async function releaseExpiredHolds(store: Store, providers: Record<string, PaymentProvider>, now = new Date()) {
  let released = 0;
  for (const o of await store.listPendingOrders()) {
    if (o.status !== "pending" || o.holdReleased || !o.holdExpiresAt || Date.parse(o.holdExpiresAt) > now.getTime()) continue;
    const r = await confirmPayment(store, providers, { orderId: o.id }).catch(() => undefined);
    if (r && r.status !== "pending") continue;
    const did = await store.transact(async (tx) => {
      const x = await tx.getOrder(o.id); if (!x || x.status !== "pending") return false;
      const ok = await releaseHold(tx, x);
      if (ok) { x.history.push({ status: "pending", at: now.toISOString(), by: "system", note: "Stock hold expired and was released" }); tx.putOrder(x); }
      return ok;
    });
    if (did) released++;
  }
  return released;
}

/** Email everyone who asked to be notified once their drop opens. Runs from the reconcile job. */
export async function sendDropNotifications(store: Store, siteUrl: string, now = new Date()) {
  let sent = 0;
  for (const d of await store.listDrops()) {
    if (d.notifiedAt || Date.parse(d.startAt) > now.getTime() || Date.parse(d.endAt) <= now.getTime()) continue;
    const product = await store.getProduct(d.productId); if (!product) continue;
    for (const email of await store.listDropNotify(d.id)) {
      await sendEmail({ to: email, subject: `MARGZJIN drop is live: ${product.name}`, html: `<p>${product.name} is live now. Units are limited.</p><p><a href="${siteUrl}/product/${product.slug}">Shop the drop</a></p>` });
      sent++;
    }
    await store.saveDrop({ ...d, notifiedAt: now.toISOString() });
  }
  return sent;
}
