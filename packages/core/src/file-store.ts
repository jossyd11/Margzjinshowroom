import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DEFAULT_DELIVERY_FEES, type Order, type Product, type Coupon, type Subscriber } from "@margzjin/shared";
import type { Store, Tx, Movement, AuditEntry } from "./store";
import { seedProducts, seedCoupons } from "./seed";

interface Data {
  products: Product[]; orders: Order[]; coupons: Coupon[]; subscribers: Subscriber[];
  audit: AuditEntry[]; movements: Movement[]; deliveryFees: Record<string, number>;
}

// One lock per process, shared across bundled copies of this module (Next bundles routes separately).
const g = globalThis as unknown as { __mzLock?: Promise<unknown> };

/** Local JSON-file store for development and demos. Not for multi-instance production. */
export class FileStore implements Store {
  private file: string;
  constructor(dir: string) { this.file = path.join(dir, "store.json"); }

  private async load(): Promise<Data> {
    try { return JSON.parse(await fs.readFile(this.file, "utf8")) as Data; }
    catch {
      const d: Data = { products: seedProducts(), orders: [], coupons: seedCoupons(), subscribers: [], audit: [], movements: [], deliveryFees: { ...DEFAULT_DELIVERY_FEES } };
      await this.save(d);
      return d;
    }
  }
  private async save(d: Data) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(d, null, 1));
    await fs.rename(tmp, this.file);
  }
  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = (g.__mzLock ?? Promise.resolve()).then(fn, fn);
    g.__mzLock = run.catch(() => undefined);
    return run;
  }
  private async read<T>(fn: (d: Data) => T): Promise<T> { return this.locked(async () => fn(await this.load())); }
  private async mutate<T>(fn: (d: Data) => T): Promise<T> {
    return this.locked(async () => { const d = await this.load(); const r = fn(d); await this.save(d); return r; });
  }
  private clone<T>(x: T): T { return x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T); }

  transact<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.locked(async () => {
      const d = await this.load();
      const tx: Tx = {
        getOrder: async (id) => this.clone(d.orders.find((o) => o.id === id)),
        getProduct: async (id) => this.clone(d.products.find((p) => p.id === id)),
        getCoupon: async (c) => this.clone(d.coupons.find((x) => x.code === c)),
        putOrder: (o) => { const i = d.orders.findIndex((x) => x.id === o.id); const c = this.clone(o); i < 0 ? d.orders.push(c) : (d.orders[i] = c); },
        putProduct: (p) => { const i = d.products.findIndex((x) => x.id === p.id); const c = this.clone(p); i < 0 ? d.products.push(c) : (d.products[i] = c); },
        putCoupon: (c) => { const i = d.coupons.findIndex((x) => x.code === c.code); const k = this.clone(c); i < 0 ? d.coupons.push(k) : (d.coupons[i] = k); },
        addMovement: (m) => { d.movements.push(m); },
      };
      const r = await fn(tx);
      await this.save(d);
      return r;
    });
  }
  listProducts() { return this.read((d) => this.clone(d.products)); }
  getProduct(k: string) { return this.read((d) => this.clone(d.products.find((p) => p.id === k || p.slug === k))); }
  saveProduct(p: Product) { return this.mutate((d) => { const i = d.products.findIndex((x) => x.id === p.id); i < 0 ? d.products.push(p) : (d.products[i] = p); }); }
  listOrders() { return this.read((d) => this.clone([...d.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))); }
  getOrder(id: string) { return this.read((d) => this.clone(d.orders.find((o) => o.id === id))); }
  getOrderByRrr(rrr: string) { return this.read((d) => this.clone(d.orders.find((o) => o.attempts.some((a) => a.rrr === rrr)))); }
  listPendingOrders() { return this.read((d) => this.clone(d.orders.filter((o) => o.status === "pending" || o.flags.includes("needs_review")))); }
  listCoupons() { return this.read((d) => this.clone(d.coupons)); }
  getCoupon(code: string) { return this.read((d) => this.clone(d.coupons.find((c) => c.code === code))); }
  saveCoupon(c: Coupon) { return this.mutate((d) => { const i = d.coupons.findIndex((x) => x.code === c.code); i < 0 ? d.coupons.push(c) : (d.coupons[i] = c); }); }
  getDeliveryFees() { return this.read((d) => ({ ...DEFAULT_DELIVERY_FEES, ...d.deliveryFees })); }
  setDeliveryFees(f: Record<string, number>) { return this.mutate((d) => { d.deliveryFees = f; }); }
  addAudit(e: Omit<AuditEntry, "id" | "at">) { return this.mutate((d) => { d.audit.push({ ...e, id: randomUUID(), at: new Date().toISOString() }); }); }
  listAudit(limit = 100) { return this.read((d) => [...d.audit].reverse().slice(0, limit)); }
  addSubscriber(s: Subscriber) {
    return this.mutate((d) => {
      const ex = d.subscribers.find((x) => x.email === s.email);
      if (ex) { ex.unsubscribed = false; return { created: false }; }
      d.subscribers.push(s); return { created: true };
    });
  }
  listSubscribers() { return this.read((d) => this.clone(d.subscribers)); }
}
