import type { Order, Product, Coupon, Subscriber } from "@margzjin/shared";

export interface Movement { id: string; sku: string; productId: string; delta: number; reason: string; orderId?: string; at: string }
export interface AuditEntry { id: string; at: string; actor: string; action: string; target: string; detail?: unknown }

/** Reads happen first, writes are applied when the callback resolves; a throw discards all writes. */
export interface Tx {
  getOrder(id: string): Promise<Order | undefined>;
  getProduct(id: string): Promise<Product | undefined>;
  getCoupon(code: string): Promise<Coupon | undefined>;
  putOrder(o: Order): void;
  putProduct(p: Product): void;
  putCoupon(c: Coupon): void;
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
  listSubscribers(): Promise<Subscriber[]>;
}
