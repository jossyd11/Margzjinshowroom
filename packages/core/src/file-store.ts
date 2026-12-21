import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DEFAULT_DELIVERY_FEES, DEFAULT_FLAGS, type Order, type Product, type Coupon, type Subscriber, type Drop, type Flags, type UserProfile, type SavedAddress } from "@margzjin/shared";
import type { Store, Tx, Movement, AuditEntry } from "./store";
import { seedProducts, seedCoupons } from "./seed";

interface Data {
  products: Product[]; orders: Order[]; coupons: Coupon[]; subscribers: Subscriber[];
  audit: AuditEntry[]; movements: Movement[]; deliveryFees: Record<string, number>;
  drops: Drop[]; dropNotify: { dropId: string; email: string }[]; flags: Flags; users: UserProfile[]; addresses: (SavedAddress & { uid: string })[];
}

// One lock per process, shared across bundled copies of this module (Next bundles routes separately).
const g = globalThis as unknown as { __mzLock?: Promise<unknown> };

/** Local JSON-file store for development and demos. Not for multi-instance production. */
export class FileStore implements Store {
  private file: string;
  constructor(dir: string) { this.file = path.join(dir, "store.json"); }

  private async load(): Promise<Data> {
    try {
      const d = JSON.parse(await fs.readFile(this.file, "utf8")) as Data;
      d.drops ??= []; d.dropNotify ??= []; d.flags ??= { ...DEFAULT_FLAGS }; d.users ??= []; d.addresses ??= [];
      return d;
    }
    catch {
      // On Netlify (and other serverless envs) the data dir is /tmp which starts empty.
      // If we shipped a pre-seeded store.json at build time (scripts/seed-preview.mjs), use it.
      // __dirname here is the compiled function directory; the Next.js / Netlify bundler places
      // static files relative to the server root. We try several known locations.
      let d: Data | undefined;
      const candidates = [
        path.resolve(process.cwd(), "public/_data/store.json"),
        path.resolve(__dirname, "../../../../public/_data/store.json"),
        path.resolve(__dirname, "../../../public/_data/store.json"),
        path.resolve(__dirname, "../../public/_data/store.json"),
        path.resolve(__dirname, "../public/_data/store.json"),
        "/var/task/public/_data/store.json",
        "/var/task/apps/web/public/_data/store.json",
      ];
      for (const p of candidates) {
        try {
          const parsed = JSON.parse(await fs.readFile(p, "utf8")) as Data;
          parsed.drops ??= []; parsed.dropNotify ??= []; parsed.flags ??= { ...DEFAULT_FLAGS }; parsed.users ??= []; parsed.addresses ??= [];
          d = parsed;
          break;
        } catch { /* try next */ }
      }
      if (!d) {
        d = { products: seedProducts(), orders: [], coupons: seedCoupons(), subscribers: [], audit: [], movements: [], deliveryFees: { ...DEFAULT_DELIVERY_FEES }, drops: [], dropNotify: [], flags: { ...DEFAULT_FLAGS }, users: [], addresses: [] };
      }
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
        getDrop: async (id) => this.clone(d.drops.find((x) => x.id === id)),
        putOrder: (o) => { const i = d.orders.findIndex((x) => x.id === o.id); const c = this.clone(o); i < 0 ? d.orders.push(c) : (d.orders[i] = c); },
        putProduct: (p) => { const i = d.products.findIndex((x) => x.id === p.id); const c = this.clone(p); i < 0 ? d.products.push(c) : (d.products[i] = c); },
        putCoupon: (c) => { const i = d.coupons.findIndex((x) => x.code === c.code); const k = this.clone(c); i < 0 ? d.coupons.push(k) : (d.coupons[i] = k); },
        putDrop: (x) => { const i = d.drops.findIndex((y) => y.id === x.id); const k = this.clone(x); i < 0 ? d.drops.push(k) : (d.drops[i] = k); },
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
  unsubscribe(email: string) { return this.mutate((d) => { const s = d.subscribers.find((x) => x.email === email.toLowerCase()); if (!s) return false; s.unsubscribed = true; return true; }); }
  listDrops() { return this.read((d) => this.clone(d.drops)); }
  getDrop(id: string) { return this.read((d) => this.clone(d.drops.find((x) => x.id === id))); }
  getDropByProduct(pid: string) { return this.read((d) => this.clone(d.drops.find((x) => x.productId === pid))); }
  saveDrop(x: Drop) { return this.mutate((d) => { const i = d.drops.findIndex((y) => y.id === x.id); i < 0 ? d.drops.push(x) : (d.drops[i] = x); }); }
  addDropNotify(dropId: string, email: string) { return this.mutate((d) => { const e = email.toLowerCase(); if (d.dropNotify.some((n) => n.dropId === dropId && n.email === e)) return { created: false }; d.dropNotify.push({ dropId, email: e }); return { created: true }; }); }
  listDropNotify(dropId: string) { return this.read((d) => d.dropNotify.filter((n) => n.dropId === dropId).map((n) => n.email)); }
  getFlags() { return this.read((d) => ({ ...DEFAULT_FLAGS, ...d.flags })); }
  setFlags(f: Flags) { return this.mutate((d) => { d.flags = f; }); }
  getUser(uid: string) { return this.read((d) => this.clone(d.users.find((u) => u.uid === uid))); }
  getUserByEmail(email: string) { return this.read((d) => this.clone(d.users.find((u) => u.email === email.toLowerCase()))); }
  saveUser(u: UserProfile) { return this.mutate((d) => { const i = d.users.findIndex((x) => x.uid === u.uid); i < 0 ? d.users.push(u) : (d.users[i] = u); }); }
  deleteUser(uid: string) { return this.mutate((d) => { d.users = d.users.filter((u) => u.uid !== uid); d.addresses = d.addresses.filter((a) => a.uid !== uid); d.orders.forEach((o) => { if (o.uid === uid) delete o.uid; }); }); }
  listAddresses(uid: string) { return this.read((d) => this.clone(d.addresses.filter((a) => a.uid === uid).map(({ uid: _u, ...a }) => a as SavedAddress))); }
  saveAddress(uid: string, a: SavedAddress) { return this.mutate((d) => { const i = d.addresses.findIndex((x) => x.uid === uid && x.id === a.id); const r = { ...a, uid }; i < 0 ? d.addresses.push(r) : (d.addresses[i] = r); }); }
  deleteAddress(uid: string, id: string) { return this.mutate((d) => { d.addresses = d.addresses.filter((a) => !(a.uid === uid && a.id === id)); }); }
  listOrdersByUid(uid: string) { return this.read((d) => this.clone(d.orders.filter((o) => o.uid === uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))); }
  claimOrders(email: string, uid: string) { return this.mutate((d) => { let n = 0; for (const o of d.orders) if (!o.uid && o.customer.email.toLowerCase() === email.toLowerCase()) { o.uid = uid; n++; } return n; }); }
  listSubscribers() { return this.read((d) => this.clone(d.subscribers)); }
}
