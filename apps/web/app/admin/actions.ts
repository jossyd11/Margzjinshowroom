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
import { requireAdmin } from "@/lib/auth";
import { processUpload } from "@/lib/uploads";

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
function parseSizeChart(text: string): { sizeChart?: { columns: string[]; rows: string[][] } } {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean); if (lines.length < 2) return {};
  const cut = (l: string) => l.split(",").map((c) => c.trim());
  const columns = cut(lines[0]!); const rows = lines.slice(1).map(cut);
  if (columns.length < 2 || rows.some((r) => r.length !== columns.length)) throw new AppError("invalid_input", "Size chart: every row needs the same number of comma-separated values as the header");
  return { sizeChart: { columns, rows } };
}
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
      mainImage: main, gallery: [], colorImages: {}, colorHex: {}, models: [], variants, createdAt: now, updatedAt: now,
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
      ...parseSizeChart(s(f, "sizeChart")),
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

// ---------- drops & settings ----------
import { saveDropAdmin, inspectGlb, matchVariants, validateGlbDeep } from "@margzjin/core";
import { modelsDir } from "@/lib/uploads";
import { ModelSchema } from "@margzjin/shared";

export async function saveDrop(f: FormData) {
  const actor = await requireAdmin(); const p = "/admin/drops";
  await guard(p, async () => {
    const st = await getStore(); const productId = s(f, "productId");
    const drop = await saveDropAdmin(st, actor, {
      id: s(f, "id") || slugify(`${productId}-${new Date().toISOString().slice(0, 10)}`), productId,
      startAt: new Date(s(f, "startAt")).toISOString(), endAt: new Date(s(f, "endAt")).toISOString(),
      totalUnits: Number(s(f, "totalUnits")), maxPerCustomer: Number(s(f, "maxPerCustomer")),
    });
    const prod = (await st.getProduct(productId))!;
    if (prod.status !== "limited_drop") await saveProductAdmin(st, actor, { ...prod, status: "limited_drop" });
    return drop;
  });
  go(p, "Drop saved. The product is now a limited drop.", "ok");
}
export async function saveFlags(f: FormData) {
  const actor = await requireAdmin(); const st = await getStore();
  await st.setFlags({ preorders: f.get("preorders") === "on", drops: f.get("drops") === "on" });
  await st.addAudit({ actor, action: "flags.save", target: "flags", detail: { preorders: f.get("preorders") === "on", drops: f.get("drops") === "on" } });
  go("/admin/settings", "Saved", "ok");
}

// ---------- 3D models ----------
export async function uploadModel(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const p = `/admin/products/${id}/models`;
  await guard(p, async () => {
    const st = await getStore(); const prod = await st.getProduct(id); if (!prod) throw new AppError("not_found", "Product not found", 404);
    if (prod.models.length >= 3) throw new AppError("invalid_input", "At most 3 models per product");
    const file = f.get("glb") as File; if (!file || file.size === 0) throw new AppError("invalid_input", "Choose a .glb file");
    const buf = new Uint8Array(await file.arrayBuffer());
    const report = inspectGlb(buf); if (!report.ok || !report.info) throw new AppError("invalid_input", `Model rejected: ${report.errors.join("; ")}`);
    const deep = await validateGlbDeep(buf); if (deep.length) throw new AppError("invalid_input", `Model rejected by the glTF validator: ${deep.join("; ")}`);
    const mid = randomUUID().slice(0, 8);
    await fs.mkdir(modelsDir(), { recursive: true }); await fs.writeFile(path.join(modelsDir(), `${mid}.glb`), buf);
    const colors = [...new Set(prod.variants.map((v) => v.color))];
    const m = matchVariants(report.info.variantNames, colors);
    const model = ModelSchema.parse({ id: mid, glbPath: `m/${mid}.glb`, sizeBytes: report.info.sizeBytes, triangles: report.info.triangles, variantNames: report.info.variantNames, variantMap: m.map });
    await saveProductAdmin(st, actor, { ...prod, models: [...prod.models, model] });
    await st.addAudit({ actor, action: "model.upload", target: `${id}/${mid}`, detail: { warnings: report.warnings, ...m } });
  });
  go(p, "Model uploaded and validated. Set the camera, hotspots and fit note, then preview each color.", "ok");
}
export async function saveModel(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const mid = s(f, "modelId"); const p = `/admin/products/${id}/models`;
  await guard(p, async () => {
    const st = await getStore(); const prod = (await st.getProduct(id))!; const cur = prod.models.find((m) => m.id === mid); if (!cur) throw new AppError("not_found", "Model not found", 404);
    const hotspots = s(f, "hotspots").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [label, position, normal] = l.split("|").map((x) => x.trim()); return { label: label ?? "", position: position ?? "", ...(normal ? { normal } : {}) }; });
    const height = Number(s(f, "figureHeight"));
    const colors = [...new Set(prod.variants.map((v) => v.color))];
    const variantMap: Record<string, string> = {};
    for (const c of colors) { const v = s(f, `vm_${c}`); if (v) variantMap[c] = v; }
    const parsed = ModelSchema.safeParse({
      ...cur, cameraOrbit: s(f, "cameraOrbit") || cur.cameraOrbit, autoRotate: f.get("autoRotate") === "on", hotspots, variantMap, sizeWorn: s(f, "sizeWorn") || undefined,
      figure: height > 0 ? { type: s(f, "figureType") || "mannequin", heightCm: Math.round(height), poseName: s(f, "pose") || undefined } : undefined,
      placeholder: f.get("placeholder") === "on" ? true : undefined,
    });
    if (!parsed.success) throw new AppError("invalid_input", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    await saveProductAdmin(st, actor, { ...prod, models: prod.models.map((m) => (m.id === mid ? parsed.data : m)) });
  });
  go(p, "Model saved", "ok");
}
export async function deleteModel(f: FormData) {
  const actor = await requireAdmin(); const id = s(f, "id"); const mid = s(f, "modelId"); const p = `/admin/products/${id}/models`;
  await guard(p, async () => { const st = await getStore(); const prod = (await st.getProduct(id))!; await saveProductAdmin(st, actor, { ...prod, models: prod.models.filter((m) => m.id !== mid) }); });
  go(p, "Model removed", "ok");
}
