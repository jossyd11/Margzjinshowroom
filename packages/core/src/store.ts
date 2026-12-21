import type { Order, Product, Coupon, Subscriber, Drop, Flags, UserProfile, SavedAddress } from "@margzjin/shared";

export interface Movement { id: string; sku: string; productId: string; delta: number; reason: string; orderId?: string; at: string }
export interface AuditEntry { id: string; at: string; actor: string; action: string; target: string; detail?: unknown }

/** Reads happen first, writes are applied when the callback resolves; a throw discards all writes. */
export interface Tx {
  getOrder(id: string): Promise<Order | undefined>;
  getProduct(id: string): Promise<Product | undefined>;
  getCoupon(code: string): Promise<Coupon | undefined>;
  getDrop(id: string): Promise<Drop | undefined>;
  putOrder(o: Order): void;
  putProduct(p: Product): void;
  putCoupon(c: Coupon): void;
  putDrop(d: Drop): void;
  addMovement(m: Movement): void;
}

export interface Store {
  transact<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  listProducts(): Promise<Product[]>;
  getProduct(idOrSlug: string): Promise<Product | undefined>;
  saveProduct(p: Product): Promise<void>;
  listOrders(): Promise<Order[]>;
  getOrder(id: string): Promise<Order | undefined>;
  getOrderByRrr(rrr: string): Promise<Order | undefined>;
  listPendingOrders(): Promise<Order[]>;
  listCoupons(): Promise<Coupon[]>;
  getCoupon(code: string): Promise<Coupon | undefined>;
  saveCoupon(c: Coupon): Promise<void>;
  getDeliveryFees(): Promise<Record<string, number>>;
  setDeliveryFees(f: Record<string, number>): Promise<void>;
  addAudit(e: Omit<AuditEntry, "id" | "at">): Promise<void>;
  listAudit(limit?: number): Promise<AuditEntry[]>;
  addSubscriber(s: Subscriber): Promise<{ created: boolean }>;
  unsubscribe(email: string): Promise<boolean>;
  listSubscribers(): Promise<Subscriber[]>;
  // drops
  listDrops(): Promise<Drop[]>;
  getDrop(id: string): Promise<Drop | undefined>;
  getDropByProduct(productId: string): Promise<Drop | undefined>;
  saveDrop(d: Drop): Promise<void>;
  addDropNotify(dropId: string, email: string): Promise<{ created: boolean }>;
  listDropNotify(dropId: string): Promise<string[]>;
  // feature flags (kill switches)
  getFlags(): Promise<Flags>;
  setFlags(f: Flags): Promise<void>;
  // accounts
  getUser(uid: string): Promise<UserProfile | undefined>;
  getUserByEmail(email: string): Promise<UserProfile | undefined>;
  saveUser(u: UserProfile): Promise<void>;
  /** removes profile and saved addresses; orders are kept for accounting but detached from the account */
  deleteUser(uid: string): Promise<void>;
  listAddresses(uid: string): Promise<SavedAddress[]>;
  saveAddress(uid: string, a: SavedAddress): Promise<void>;
  deleteAddress(uid: string, id: string): Promise<void>;
  listOrdersByUid(uid: string): Promise<Order[]>;
  /** attach guest orders placed with this email to the account (only call for verified emails) */
  claimOrders(email: string, uid: string): Promise<number>;
}
