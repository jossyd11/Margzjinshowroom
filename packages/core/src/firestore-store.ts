import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore, type Transaction } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { DEFAULT_DELIVERY_FEES, DEFAULT_FLAGS, type Order, type Product, type Coupon, type Subscriber, type Drop, type Flags, type UserProfile, type SavedAddress } from "@margzjin/shared";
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

  /** drops written in the current transaction; mirrored to Realtime Database after commit */
  async transact<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const touched: Drop[] = [];
    const result = await this.db.runTransaction(async (t: Transaction) => {
      const writes: Array<() => void> = [];
      touched.length = 0;
      const tx: Tx = {
        getOrder: async (id) => strip((await t.get(this.col("orders").doc(id))).data() as Stored<Order> | undefined),
        getProduct: async (id) => (await t.get(this.col("products").doc(id))).data() as Product | undefined,
        getCoupon: async (c) => (await t.get(this.col("coupons").doc(c))).data() as Coupon | undefined,
        getDrop: async (id) => (await t.get(this.col("drops").doc(id))).data() as Drop | undefined,
        putDrop: (d) => { touched.push(d); writes.push(() => t.set(this.col("drops").doc(d.id), d)); },
        putOrder: (o) => writes.push(() => t.set(this.col("orders").doc(o.id), toStored(o))),
        putProduct: (p) => writes.push(() => t.set(this.col("products").doc(p.id), p)),
        putCoupon: (c) => writes.push(() => t.set(this.col("coupons").doc(c.code), c)),
        addMovement: (m: Movement) => writes.push(() => t.set(this.col("inventoryMovements").doc(m.id), m)),
      };
      const r = await fn(tx);
      writes.forEach((w) => w()); // all reads are done; apply buffered writes
      return r;
    });
    for (const d of touched) await this.mirrorDrop(d);
    return result;
  }
  /** Live counter for the storefront (Realtime Database). Best effort: Firestore stays the source of truth. */
  async mirrorDrop(d: Drop) {
    if (!process.env.FIREBASE_DATABASE_URL && !process.env.FIREBASE_DATABASE_EMULATOR_HOST) return;
    try {
      const { getDatabase } = await import("firebase-admin/database");
      await getDatabase().ref(`drops/${d.id}`).set({ unitsLeft: d.unitsLeft, startAt: d.startAt, endAt: d.endAt });
    } catch (e) { console.error("[rtdb] mirror failed", (e as Error).message); }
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
  async unsubscribe(email: string) {
    const ref = this.col("subscribers").doc(subId(email)); const d = await ref.get();
    if (!d.exists) return false; await ref.update({ unsubscribed: true }); return true;
  }
  async listDrops() { return (await this.col("drops").get()).docs.map((d) => d.data() as Drop); }
  async getDrop(id: string) { return (await this.col("drops").doc(id).get()).data() as Drop | undefined; }
  async getDropByProduct(pid: string) { const q = await this.col("drops").where("productId", "==", pid).limit(1).get(); return q.empty ? undefined : (q.docs[0]!.data() as Drop); }
  async saveDrop(d: Drop) { await this.col("drops").doc(d.id).set(d); await this.mirrorDrop(d); }
  async addDropNotify(dropId: string, email: string) {
    const ref = this.col("dropNotify").doc(`${dropId}_${subId(email)}`);
    if ((await ref.get()).exists) return { created: false };
    await ref.set({ dropId, email: email.toLowerCase(), createdAt: new Date().toISOString() }); return { created: true };
  }
  async listDropNotify(dropId: string) { return (await this.col("dropNotify").where("dropId", "==", dropId).get()).docs.map((d) => d.data().email as string); }
  async getFlags() { return { ...DEFAULT_FLAGS, ...(((await this.col("config").doc("flags").get()).data() as Partial<Flags> | undefined) ?? {}) }; }
  async setFlags(f: Flags) { await this.col("config").doc("flags").set(f); }
  async getUser(uid: string) { return (await this.col("users").doc(uid).get()).data() as UserProfile | undefined; }
  async getUserByEmail(email: string) { const q = await this.col("users").where("email", "==", email.toLowerCase()).limit(1).get(); return q.empty ? undefined : (q.docs[0]!.data() as UserProfile); }
  async saveUser(u: UserProfile) { await this.col("users").doc(u.uid).set(u); }
  async deleteUser(uid: string) {
    const ref = this.col("users").doc(uid);
    for (const a of (await ref.collection("addresses").get()).docs) await a.ref.delete();
    await ref.delete();
    for (const o of (await this.col("orders").where("uid", "==", uid).get()).docs) await o.ref.update({ uid: (await import("firebase-admin/firestore")).FieldValue.delete() });
  }
  async listAddresses(uid: string) { return (await this.col("users").doc(uid).collection("addresses").get()).docs.map((d) => d.data() as SavedAddress); }
  async saveAddress(uid: string, a: SavedAddress) { await this.col("users").doc(uid).collection("addresses").doc(a.id).set(a); }
  async deleteAddress(uid: string, id: string) { await this.col("users").doc(uid).collection("addresses").doc(id).delete(); }
  async listOrdersByUid(uid: string) { return (await this.col("orders").where("uid", "==", uid).orderBy("createdAt", "desc").limit(100).get()).docs.map((d) => strip(d.data() as Stored<Order>)!); }
  async claimOrders(email: string, uid: string) {
    const q = await this.col("orders").where("customer.email", "==", email.toLowerCase()).limit(200).get(); let n = 0;
    for (const d of q.docs) if (!d.data().uid) { await d.ref.update({ uid }); n++; }
    return n;
  }
  async listSubscribers() { return (await this.col("subscribers").orderBy("createdAt", "desc").limit(1000).get()).docs.map((d) => d.data() as Subscriber); }
}
