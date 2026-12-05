"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { AppError, saveProductAdmin, saveCouponAdmin, updateOrderStatus, refundOrder, clearFlags, rateLimit } from "@margzjin/core";
import { CATEGORIES, PRODUCT_STATUSES, NIGERIA_STATES, nairaToKobo, type ImageRef, type Product, type OrderStatus, type Variant } from "@margzjin/shared";
import { getStore, getProviders } from "@/lib/server";
import { checkPassword, startAdminSession, endAdminSession, requireAdmin } from "@/lib/admin-auth";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function go(p: string, msg?: string, kind: "ok" | "err" = "err"): never {
  redirect(msg ? `${p}${p.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}` : p);
}
async function guard<T>(p: string, fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) { if (e instanceof AppError) go(p, e.message); throw e; }
}
const naira = (v: string) => (v === "" ? undefined : nairaToKobo(Number(v)));
const isoOrUndef = (v: string) => (v ? new Date(v).toISOString() : undefined);
const slugify = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

// ---------- session ----------
export async function login(f: FormData) {
  if (!rateLimit("admin-login", 8, 60_000)) go("/admin/login", "Too many attempts. Wait a minute.");
  if (!checkPassword(s(f, "password"))) go("/admin/login", "Wrong password");
  await startAdminSession(); redirect("/admin");
}
export async function logout() { await endAdminSession(); redirect("/admin/login"); }

// ---------- orders ----------
export async function changeStatus(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const to = s(f, "to") as OrderStatus; const p = `/admin/orders/${id}`;
  const carrier = s(f, "carrier"), number = s(f, "number"), url = s(f, "url");
  await guard(p, async () => updateOrderStatus(await getStore(), actor, id, to, {
    ...(carrier && number ? { tracking: { carrier, number, ...(url ? { url } : {}) } } : {}), note: s(f, "note") || undefined }));
  revalidatePath(p); go(p, `Status changed to ${to}`, "ok");
}
export async function refund(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const p = `/admin/orders/${id}`;
  const r = await guard(p, async () => refundOrder(await getStore(), getProviders().all, actor, id, s(f, "note") || undefined));
  go(p, r.manual ? `Marked refunded. ${r.note}` : r.note, "ok");
}
export async function reviewFlags(f: FormData) {
  const a = await requireAdmin(); const id = s(f, "id");
  await guard(`/admin/orders/${id}`, async () => clearFlags(await getStore(), a, id)); go(`/admin/orders/${id}`, "Flags cleared", "ok");
}

// ---------- images ----------
const uploadsDir = () => path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "uploads");
/** Validate type and size, strip EXIF (re-encode), cap width at 1600, make a blur placeholder. */
async function processUpload(file: File, alt: string, color?: string): Promise<ImageRef> {
  if (!file || file.size === 0) throw new AppError("invalid_input", "Choose an image file");
  if (file.size > 8 * 1024 * 1024) throw new AppError("invalid_input", "Image is larger than 8 MB");
  if (!alt.trim()) throw new AppError("invalid_input", "Alt text is required");
  const buf = Buffer.from(await file.arrayBuffer());
  let meta; try { meta = await sharp(buf).metadata(); } catch { throw new AppError("invalid_input", "That file is not a valid image"); }
  if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) throw new AppError("invalid_input", "Only JPEG, PNG or WebP images are allowed");
  const id = randomUUID().slice(0, 8);
  const base = sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true });
  const out = await base.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const blur = await base.clone().resize(12).blur().webp({ quality: 40 }).toBuffer();
  await fs.mkdir(uploadsDir(), { recursive: true });
  await fs.writeFile(path.join(uploadsDir(), `${id}.jpg`), out.data);
  return { id, path: `uploads/${id}.jpg`, alt: alt.trim(), width: out.info.width, height: out.info.height, blur: `data:image/webp;base64,${blur.toString("base64")}`, ...(color ? { color } : {}) };
}
function rebuildColorImages(p: Product): Product {
  const ci: Record<string, string[]> = {};
  for (const im of [p.mainImage, ...p.gallery]) if (im.color) (ci[im.color] ??= []).push(im.id);
  return { ...p, colorImages: ci };
}

export async function addImage(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const p = `/admin/products/${id}`;
  await guard(p, async () => {
    const st = await getStore(); const prod = await st.getProduct(id); if (!prod) throw new AppError("not_found", "Product not found", 404);
    if (prod.gallery.length >= 8) throw new AppError("invalid_input", "A product can have at most 8 gallery images");
    const img = await processUpload(f.get("file") as File, s(f, "alt"), s(f, "color") || undefined);
    await saveProductAdmin(st, actor, rebuildColorImages({ ...prod, gallery: [...prod.gallery, img] }));
  });
  go(p, "Image added", "ok");
}
export async function imageOp(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const imageId = s(f, "imageId"); const op = s(f, "op"); const p = `/admin/products/${id}`;
  await guard(p, async () => {
    const st = await getStore(); const prod = (await st.getProduct(id))!;
    let { mainImage, gallery } = prod; const i = gallery.findIndex((g) => g.id === imageId);
    if (op === "main" && i >= 0) { const old = mainImage; mainImage = gallery[i]!; gallery = gallery.map((g, k) => (k === i ? old : g)); }
    else if (op === "delete" && i >= 0) gallery = gallery.filter((g) => g.id !== imageId);
    else if (op === "up" && i > 0) { const c = [...gallery]; [c[i - 1], c[i]] = [c[i]!, c[i - 1]!]; gallery = c; }
    else if (op === "delete") throw new AppError("invalid_input", "Set another image as main before deleting the main image");
    await saveProductAdmin(st, actor, rebuildColorImages({ ...prod, mainImage, gallery }));
  });
  go(p, undefined);
}

// ---------- products ----------
export async function createProduct(f: FormData) {
  const actor = await requireAdmin(); const name = s(f, "name");
  const colors = s(f, "colors").split(",").map((x) => x.trim()).filter(Boolean); const sizes = s(f, "sizes").split(",").map((x) => x.trim()).filter(Boolean);
  const id = slugify(name); const p = "/admin/products/new";
  await guard(p, async () => {
    if (!id || !colors.length || !sizes.length) throw new AppError("invalid_input", "Name, at least one color and one size are required");
    const st = await getStore(); if (await st.getProduct(id)) throw new AppError("invalid_input", "A product with that name already exists");
    const main = await processUpload(f.get("file") as File, s(f, "alt"), colors[0]);
    const price = naira(s(f, "price")); if (!price) throw new AppError("invalid_input", "Enter a price");
    const stock = Number(s(f, "stock") || 0); const now = new Date().toISOString();
    const variants: Variant[] = colors.flatMap((c) => sizes.map((z) => ({ sku: `${slugify(c).toUpperCase().slice(0, 4)}-${z.toUpperCase()}-${id.slice(0, 4).toUpperCase()}`, color: c, size: z, stock, price })));
    await saveProductAdmin(st, actor, rebuildColorImages({
      id, slug: id, name, description: s(f, "description"), category: s(f, "category") as Product["category"], status: "draft", details: [],
      mainImage: main, gallery: [], colorImages: {}, colorHex: {}, variants, createdAt: now, updatedAt: now,
    }));
  });
  go(`/admin/products/${id}`, "Product created as a draft. Review it, then set status to Published.", "ok");
}

export async function saveProduct(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const p = `/admin/products/${id}`;
  await guard(p, async () => {
    const st = await getStore(); const prod = await st.getProduct(id); if (!prod) throw new AppError("not_found", "Product not found", 404);
    const status = s(f, "status") as Product["status"];
    if (!(PRODUCT_STATUSES as readonly string[]).includes(status) || !(CATEGORIES as readonly string[]).includes(s(f, "category"))) throw new AppError("invalid_input", "Bad status or category");
    const variants: Variant[] = prod.variants.map((v, i) => {
      const price = naira(s(f, `v${i}_price`)); const sale = naira(s(f, `v${i}_sale`));
      return { sku: v.sku, color: v.color, size: v.size, stock: Math.max(0, Math.floor(Number(s(f, `v${i}_stock`) || 0))), price: price ?? v.price,
        ...(sale != null ? { salePrice: sale } : {}), ...(isoOrUndef(s(f, `v${i}_start`)) ? { saleStartsAt: isoOrUndef(s(f, `v${i}_start`)) } : {}), ...(isoOrUndef(s(f, `v${i}_end`)) ? { saleEndsAt: isoOrUndef(s(f, `v${i}_end`)) } : {}) };
    });
    const alt = (im: ImageRef): ImageRef => { const a = s(f, `alt_${im.id}`); const c = s(f, `color_${im.id}`); const { color: _c, ...rest } = im; return { ...rest, alt: a || im.alt, ...(c ? { color: c } : {}) }; };
    const preCap = s(f, "preCap");
    const next: Product = rebuildColorImages({
      ...prod, name: s(f, "name"), description: s(f, "description"), category: s(f, "category") as Product["category"], status,
      details: s(f, "details").split("\n").map((x) => x.trim()).filter(Boolean), variants, mainImage: alt(prod.mainImage), gallery: prod.gallery.map(alt),
      ...(preCap !== "" ? { preorder: { cap: Math.max(0, Math.floor(Number(preCap))), sold: prod.preorder?.sold ?? 0, shipDate: isoOrUndef(s(f, "preShip")) ?? prod.preorder?.shipDate ?? new Date().toISOString(), policy: s(f, "prePolicy") || undefined } } : {}),
    });
    await saveProductAdmin(st, actor, next);
  });
  revalidatePath("/", "layout"); go(p, "Saved", "ok");
}

// ---------- coupons & delivery ----------
export async function saveCoupon(f: FormData) {
  const actor = await requireAdmin(); const percent = Number(s(f, "percent") || 0); const fixed = naira(s(f, "fixed"));
  await guard("/admin/coupons", async () => saveCouponAdmin(await getStore(), actor, {
    code: s(f, "code").toUpperCase(), ...(percent ? { percent } : {}), ...(fixed ? { fixed } : {}), minSubtotal: naira(s(f, "min")), maxUses: s(f, "max") ? Number(s(f, "max")) : undefined,
    expiresAt: isoOrUndef(s(f, "expires")), active: f.get("active") === "on", used: Number(s(f, "used") || 0),
  }));
  go("/admin/coupons", "Coupon saved", "ok");
}
export async function saveDelivery(f: FormData) {
  const actor = await requireAdmin(); const fees: Record<string, number> = {};
  for (const st of NIGERIA_STATES) { const v = naira(s(f, `fee_${st}`)); if (v == null) go("/admin/delivery", `Missing fee for ${st}`); fees[st] = v; }
  const store = await getStore(); await store.setDeliveryFees(fees); await store.addAudit({ actor, action: "delivery.save", target: "deliveryFees" });
  go("/admin/delivery", "Delivery fees saved", "ok");
}
