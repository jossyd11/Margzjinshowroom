import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore, type Transaction } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { DEFAULT_DELIVERY_FEES, type Order, type Product, type Coupon, type Subscriber } from "@margzjin/shared";
import type { Store, Tx, Movement, AuditEntry } from "./store";
import { seedProducts, seedCoupons } from "./seed";

type Stored<T> = T & { rrrs?: string[] };
const strip = <T extends object>(d: Stored<T> | undefined): T | undefined => { if (!d) return d; const { rrrs: _r, ...rest } = d as any; return rest as T; };
const toStored = (o: Order): Stored<Order> => ({ ...o, rrrs: o.attempts.map((a) => a.rrr).filter((x): x is string => !!x) });
const subId = (email: string) => encodeURIComponent(email.toLowerCase());

/** Firestore implementation. Uses default credentials on Cloud Functions; the emulator via FIRESTORE_EMULATOR_HOST. */
export class FirestoreStore implements Store {
  private db: Firestore;
  constructor(db?: Firestore) {
    if (db) { this.db = db; return; }
    if (!getApps().length) initializeApp(process.env.FIREBASE_PROJECT_ID ? { projectId: process.env.FIREBASE_PROJECT_ID } : undefined);
    this.db = getFirestore();
    try { this.db.settings({ ignoreUndefinedProperties: true }); } catch { /* already configured */ }
  }
  private col = (n: string) => this.db.collection(n);

  async transact<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.runTransaction(async (t: Transaction) => {
      const writes: Array<() => void> = [];
      const tx: Tx = {
        getOrder: async (id) => strip((await t.get(this.col("orders").doc(id))).data() as Stored<Order> | undefined),
        getProduct: async (id) => (await t.get(this.col("products").doc(id))).data() as Product | undefined,
        getCoupon: async (c) => (await t.get(this.col("coupons").doc(c))).data() as Coupon | undefined,
        putOrder: (o) => writes.push(() => t.set(this.col("orders").doc(o.id), toStored(o))),
        putProduct: (p) => writes.push(() => t.set(this.col("products").doc(p.id), p)),
        putCoupon: (c) => writes.push(() => t.set(this.col("coupons").doc(c.code), c)),
        addMovement: (m: Movement) => writes.push(() => t.set(this.col("inventoryMovements").doc(m.id), m)),
      };
      const r = await fn(tx);
      writes.forEach((w) => w()); // all reads are done; apply buffered writes
      return r;
    });
  }
  /** Seeds demo catalog when empty. Call from a script, not on every request. */
  async seedIfEmpty() {
    if (!(await this.col("products").limit(1).get()).empty) return false;
    const b = this.db.batch();
    seedProducts().forEach((p) => b.set(this.col("products").doc(p.id), p));
    seedCoupons().forEach((c) => b.set(this.col("coupons").doc(c.code), c));
    b.set(this.col("config").doc("deliveryFees"), { fees: DEFAULT_DELIVERY_FEES });
    await b.commit(); return true;
  }
  async listProducts() { return (await this.col("products").get()).docs.map((d) => d.data() as Product); }
  async getProduct(k: string) {
    const d = await this.col("products").doc(k).get();
    if (d.exists) return d.data() as Product;
    const q = await this.col("products").where("slug", "==", k).limit(1).get();
    return q.empty ? undefined : (q.docs[0]!.data() as Product);
  }
  async saveProduct(p: Product) { await this.col("products").doc(p.id).set(p); }
  async listOrders() { return (await this.col("orders").orderBy("createdAt", "desc").limit(500).get()).docs.map((d) => strip(d.data() as Stored<Order>)!); }
  async getOrder(id: string) { return strip((await this.col("orders").doc(id).get()).data() as Stored<Order> | undefined); }
  async getOrderByRrr(rrr: string) {
    const q = await this.col("orders").where("rrrs", "array-contains", rrr).limit(1).get();
    return q.empty ? undefined : strip(q.docs[0]!.data() as Stored<Order>);
  }
  async listPendingOrders() {
    const q = await this.col("orders").where("status", "==", "pending").limit(200).get();
    return q.docs.map((d) => strip(d.data() as Stored<Order>)!);
  }
  async listCoupons() { return (await this.col("coupons").get()).docs.map((d) => d.data() as Coupon); }
  async getCoupon(code: string) { return (await this.col("coupons").doc(code).get()).data() as Coupon | undefined; }
  async saveCoupon(c: Coupon) { await this.col("coupons").doc(c.code).set(c); }
  async getDeliveryFees() {
    const d = (await this.col("config").doc("deliveryFees").get()).data() as { fees?: Record<string, number> } | undefined;
    return { ...DEFAULT_DELIVERY_FEES, ...(d?.fees ?? {}) };
  }
  async setDeliveryFees(f: Record<string, number>) { await this.col("config").doc("deliveryFees").set({ fees: f }); }
  async addAudit(e: Omit<AuditEntry, "id" | "at">) { const id = randomUUID(); await this.col("auditLog").doc(id).set({ ...e, id, at: new Date().toISOString() }); }
  async listAudit(limit = 100) { return (await this.col("auditLog").orderBy("at", "desc").limit(limit).get()).docs.map((d) => d.data() as AuditEntry); }
  async addSubscriber(s: Subscriber) {
    const ref = this.col("subscribers").doc(subId(s.email));
    return this.db.runTransaction(async (t) => {
      const ex = await t.get(ref);
      if (ex.exists) { t.update(ref, { unsubscribed: false }); return { created: false }; }
      t.set(ref, s); return { created: true };
    });
  }
  async listSubscribers() { return (await this.col("subscribers").orderBy("createdAt", "desc").limit(1000).get()).docs.map((d) => d.data() as Subscriber); }
}
