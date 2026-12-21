import { z } from "zod";
import { NIGERIA_STATES, LGAS } from "./nigeria";

export const CATEGORIES = ["Joggers", "Track Suits", "Short Joggers", "Hoodies", "Hats"] as const;
export const PRODUCT_STATUSES = ["draft", "published", "preorder", "limited_drop", "sold_out", "archived"] as const;

const kobo = z.number().int().nonnegative();
const iso = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "invalid date");

export const ImageRefSchema = z.object({
  id: z.string(), path: z.string(), alt: z.string(),
  width: z.number().int().positive(), height: z.number().int().positive(),
  blur: z.string().optional(), color: z.string().optional(),
});
export type ImageRef = z.infer<typeof ImageRefSchema>;

export const VariantSchema = z.object({
  sku: z.string().min(1), size: z.string().min(1), color: z.string().min(1),
  stock: z.number().int().nonnegative(),
  price: kobo.refine((n) => n > 0, "price must be > 0"),
  salePrice: kobo.optional(), saleStartsAt: iso.optional(), saleEndsAt: iso.optional(),
});
export type Variant = z.infer<typeof VariantSchema>;

const Vec = z.string().regex(/^-?\d+(\.\d+)?m? -?\d+(\.\d+)?m? -?\d+(\.\d+)?m?$/, "expected 'x y z'");
export const ModelSchema = z.object({
  id: z.string(), glbPath: z.string(), usdzPath: z.string().optional(), poster: ImageRefSchema.optional(),
  sizeBytes: z.number().int().nonnegative(), triangles: z.number().int().nonnegative(),
  cameraOrbit: z.string().default("0deg 75deg 105%"), autoRotate: z.boolean().default(true),
  hotspots: z.array(z.object({ label: z.string().min(1).max(40), position: Vec, normal: Vec.optional() })).max(8).default([]),
  figure: z.object({ type: z.string(), heightCm: z.number().int().positive(), poseName: z.string().optional() }).optional(),
  sizeWorn: z.string().optional(),
  /** names of KHR_materials_variants found in the file */
  variantNames: z.array(z.string()).default([]),
  /** product color (or SKU) -> material variant name */
  variantMap: z.record(z.string(), z.string()).default({}),
  styleModels: z.array(z.string()).default([]),
  /** true for stand-in assets that must be replaced before launch */
  placeholder: z.boolean().optional(),
});
export type Model3D = z.infer<typeof ModelSchema>;

export const SizeChartSchema = z.object({ columns: z.array(z.string()).min(2), rows: z.array(z.array(z.string())).min(1) });
export type SizeChart = z.infer<typeof SizeChartSchema>;

export const ProductSchema = z.object({
  id: z.string(), slug: z.string(), name: z.string().min(1), description: z.string(),
  category: z.enum(CATEGORIES), status: z.enum(PRODUCT_STATUSES),
  fit: z.string().optional(), pattern: z.string().optional(), details: z.array(z.string()).default([]),
  mainImage: ImageRefSchema, gallery: z.array(ImageRefSchema).max(8),
  /** color -> ordered image ids (from mainImage/gallery) */
  colorImages: z.record(z.string(), z.array(z.string())).default({}),
  colorHex: z.record(z.string(), z.string()).default({}),
  variants: z.array(VariantSchema).min(1),
  models: z.array(ModelSchema).max(3).default([]),
  sizeChart: SizeChartSchema.optional(),
  preorder: z.object({ cap: z.number().int().nonnegative(), sold: z.number().int().nonnegative(), shipDate: iso, policy: z.string().optional() }).optional(),
  createdAt: iso, updatedAt: iso,
});
export type Product = z.infer<typeof ProductSchema>;

/** Can this product be published? Needs main image + alt text. */
export function publishBlockers(p: Product): string[] {
  const out: string[] = [];
  if (!p.mainImage?.path) out.push("Main image is required");
  if (!p.mainImage?.alt?.trim()) out.push("Main image needs alt text");
  if (p.gallery.some((g) => !g.alt.trim())) out.push("Every gallery image needs alt text");
  return out;
}

// ---------- Input (untrusted) ----------
export const NG_PHONE = /^(?:\+?234|0)[789][01]\d{8}$/;
export const AddressSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(NG_PHONE, "Enter a valid Nigerian phone number"),
  line1: z.string().trim().min(3).max(200),
  landmark: z.string().trim().max(200).optional().default(""),
  lga: z.string().trim().min(2).max(100),
  state: z.enum(NIGERIA_STATES),
}).refine((a) => { const l = LGAS[a.state]; return !l || l.includes(a.lga); }, { path: ["lga"], message: "Choose an LGA that belongs to the selected state" });
export type Address = z.infer<typeof AddressSchema>;

/** Client may only send ids, quantities and a coupon code. Totals are rejected (.strict). */
export const CreateOrderInputSchema = z.strictObject({
  items: z.array(z.strictObject({ sku: z.string().min(1), productId: z.string().min(1), qty: z.number().int().min(1).max(10) })).min(1).max(20),
  email: z.string().trim().toLowerCase().email().max(200),
  address: AddressSchema,
  couponCode: z.string().trim().toUpperCase().max(40).optional(),
  newsletterOptIn: z.boolean().optional(),
  acceptTerms: z.literal(true),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

// ---------- Persisted order ----------
export const ATTEMPT_STATUSES = ["created", "pending", "successful", "failed", "expired"] as const;
export interface PaymentAttempt {
  id: string; provider: string; reference: string; rrr?: string; amount: number;
  status: (typeof ATTEMPT_STATUSES)[number]; checkoutUrl?: string; createdAt: string; updatedAt: string;
}
export interface OrderLine {
  productId: string; sku: string; name: string; color: string; size: string; qty: number;
  unitPrice: number; originalPrice: number; discountPercent: number; image: ImageRef; preorder: boolean; dropId?: string;
}
export interface Order {
  id: string; uid?: string; status: import("./order-state").OrderStatus; createdAt: string; updatedAt: string; paidAt?: string;
  /** limited-drop stock hold: units are reserved until this time unless payment is verified */
  holdExpiresAt?: string; holdReleased?: boolean;
  customer: { name: string; email: string; phone: string }; address: Address;
  lines: OrderLine[]; subtotal: number; discount: number; couponCode?: string; deliveryFee: number; total: number;
  currency: "NGN"; isPreorder: boolean; shipDate?: string; newsletterOptIn: boolean;
  attempts: PaymentAttempt[]; tracking?: { carrier: string; number: string; url?: string };
  flags: string[]; history: { status: string; at: string; by: string; note?: string }[];
}
export interface Coupon { code: string; percent?: number; fixed?: number; minSubtotal?: number; active: boolean; expiresAt?: string; maxUses?: number; used: number }
export interface Subscriber { email: string; consent: true; source: string; createdAt: string; unsubscribed?: boolean }

export interface Drop {
  id: string; productId: string; startAt: string; endAt: string;
  totalUnits: number; unitsLeft: number; maxPerCustomer: number;
  /** sha-based customer key -> units held or bought */
  perCustomer: Record<string, number>;
  notifiedAt?: string;
}
export interface Flags { preorders: boolean; drops: boolean }
export const DEFAULT_FLAGS: Flags = { preorders: true, drops: true };
export interface UserProfile { uid: string; email: string; name: string; phone?: string; createdAt: string; admin?: boolean; passwordHash?: string }
export interface SavedAddress extends Address { id: string; label?: string }
