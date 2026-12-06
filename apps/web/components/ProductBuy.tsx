"use client";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { priceView, type Product } from "@margzjin/shared";
import { Price } from "./Price";
import { useCart } from "./cart";
import { imageUrl } from "@/lib/format";
import { ModelViewer, can3D } from "./ModelViewer";
import { DropBanner } from "./DropBanner";
import { useDrop, type DropSnap } from "./useDrop";
import { track } from "@/lib/analytics";

/** Gallery + color/size selectors + add to cart. Stock shown here is a hint; the server re-checks at checkout. */
export function ProductBuy({ p, drop }: { p: Product; drop?: { id: string; snap: DropSnap } }) {
  if (drop) return <ProductBuyInner p={p} drop={drop} />;
  return <ProductBuyInner p={p} />;
}
function ProductBuyInner({ p, drop }: { p: Product; drop?: { id: string; snap: DropSnap } }) {
  const live = useDrop(drop?.id ?? "-", drop?.snap ?? ({ now: new Date().toISOString(), phase: "live", startAt: "2000-01-01", endAt: "2999-01-01", unitsLeft: 1, totalUnits: 1, maxPerCustomer: 1 } as DropSnap), !!drop);
  const dropBlocked = drop ? live.phase !== "live" : false;
  const model = p.models[0];
  const [mode, setMode] = useState<"photos" | "3d">("photos");
  const [threeD, setThreeD] = useState<{ ok: boolean; reason?: string }>({ ok: false });
  useEffect(() => { if (model) { const c = can3D(); setThreeD(c); if (!c.ok && c.reason) track("3d_load_error", { product_id: p.id, reason: c.reason }); } }, [model, p.id]);
  useEffect(() => { track("view_item", { item_id: p.id, item_name: p.name, value: p.variants[0]?.price }); }, [p.id, p.name, p.variants]);
  const colors = useMemo(() => [...new Set(p.variants.map((v) => v.color))], [p]);
  const sizes = useMemo(() => [...new Set(p.variants.map((v) => v.size))], [p]);
  const [color, setColor] = useState(colors[0]!);
  const [size, setSize] = useState<string>();
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [added, setAdded] = useState(false);
  const { add } = useCart();
  const pre = p.status === "preorder";

  const all = [p.mainImage, ...p.gallery];
  const assigned = new Set(Object.values(p.colorImages).flat());
  const shown = useMemo(() => {
    const ids = p.colorImages[color] ?? [];
    const own = ids.map((id) => all.find((i) => i.id === id)).filter(Boolean) as typeof all;
    const generic = all.filter((i) => !assigned.has(i.id));
    return own.length ? [...own, ...generic] : all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color, p]);
  const img = shown[Math.min(active, shown.length - 1)]!;

  const variant = size ? p.variants.find((v) => v.color === color && v.size === size) : undefined;
  const stockOf = (s: string) => p.variants.find((v) => v.color === color && v.size === s)?.stock ?? 0;
  const view = variant ? priceView(variant) : priceView(p.variants.find((v) => v.color === color) ?? p.variants[0]!);
  const unavailable = variant ? !pre && variant.stock === 0 : false;
  const soldPct = p.preorder ? Math.min(100, Math.round((p.preorder.sold / Math.max(1, p.preorder.cap)) * 100)) : 0;

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        {mode === "3d" && model ? (
          <ModelViewer model={model} color={color} productId={p.id} name={p.name} posterUrl={imageUrl(model.poster ?? p.mainImage)} onFail={() => setMode("photos")} />
        ) : (
        <button type="button" onClick={() => setZoom((z) => !z)} aria-label={zoom ? "Zoom out" : "Zoom in"}
          className={`relative block aspect-square w-full overflow-hidden bg-white ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`}>
          <Image key={img.id} src={imageUrl(img)} alt={img.alt} fill priority sizes="(max-width:768px) 100vw, 50vw"
            placeholder={img.blur ? "blur" : "empty"} blurDataURL={img.blur} className={`object-cover transition-transform duration-300 ${zoom ? "scale-[2]" : ""}`} />
        </button>
        )}
        {model && threeD.ok && (
          <div className="mt-2 flex gap-2" role="group" aria-label="Photo or 3D view">
            <button type="button" aria-pressed={mode === "photos"} className={`btn ${mode === "photos" ? "" : "btn-outline"}`} onClick={() => setMode("photos")}>Photos</button>
            <button type="button" aria-pressed={mode === "3d"} className={`btn ${mode === "3d" ? "" : "btn-outline"}`} onClick={() => setMode("3d")}>View in 3D</button>
          </div>)}
        {mode === "3d" && model?.figure && <p className="mt-2 text-sm text-muted">Model is {model.figure.heightCm} cm{model.sizeWorn ? ` and wears ${model.sizeWorn}` : ""}. Colors on screen are approximate.</p>}
        {shown.length > 1 && (
          <ul className="mt-3 flex gap-2 overflow-x-auto" aria-label="Product images">
            {shown.map((im, i) => (
              <li key={im.id}><button type="button" onClick={() => { setActive(i); setZoom(false); }} aria-label={`Show image ${i + 1}`} aria-current={i === active}
                className={`relative block h-16 w-16 shrink-0 overflow-hidden border-2 ${i === active ? "border-ink" : "border-transparent"}`}>
                <Image src={imageUrl(im)} alt="" fill sizes="64px" loading="lazy" className="object-cover" /></button></li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-6">
        {drop && <DropBanner dropId={drop.id} phase={live.phase} msLeft={live.msLeft} snap={live.snap} />}
        <div>
          {pre && <span className="mb-2 inline-block bg-ink px-2 py-1 text-xs font-bold text-white">PRE-ORDER</span>}
          <h1 className="font-display text-3xl">{p.name}</h1>
          <div className="mt-2"><Price view={view} size="lg" /></div>
        </div>
        <p className="text-muted">{p.description}</p>

        <fieldset>
          <legend className="label">Color: <span className="text-ink">{color}</span></legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button key={c} type="button" onClick={() => { setColor(c); setActive(0); setSize(undefined); setAdded(false); }} aria-pressed={c === color} title={c}
                className={`flex min-h-11 items-center gap-2 border px-3 ${c === color ? "border-ink" : "border-line"}`}>
                <span className="h-4 w-4 rounded-full border border-line" style={{ background: p.colorHex[c] ?? "#ccc" }} />{c}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">Size</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const out = !pre && stockOf(s) === 0;
              return <button key={s} type="button" disabled={out} onClick={() => { setSize(s); setAdded(false); }} aria-pressed={s === size}
                className={`min-h-11 min-w-12 border px-3 ${s === size ? "border-ink bg-ink text-white" : "border-line"} ${out ? "text-muted line-through opacity-50" : ""}`}>{s}</button>;
            })}
          </div>
          {variant && !pre && variant.stock > 0 && variant.stock <= 5 && <p className="mt-2 text-sm font-medium text-accent">Only {variant.stock} left</p>}
        </fieldset>

        {pre && p.preorder && (
          <div className="border border-line bg-white p-4 text-sm">
            <p className="font-semibold">Pre-order: ships around {new Date(p.preorder.shipDate).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}</p>
            <div className="mt-2 h-2 bg-line" role="progressbar" aria-valuenow={soldPct} aria-valuemin={0} aria-valuemax={100} aria-label="Pre-order places taken"><div className="h-2 bg-accent" style={{ width: `${soldPct}%` }} /></div>
            <p className="mt-1 text-muted">{Math.max(0, p.preorder.cap - p.preorder.sold)} of {p.preorder.cap} places left</p>
            {p.preorder.policy && <p className="mt-2 text-muted">{p.preorder.policy}</p>}
          </div>
        )}

        <div className="space-y-2">
          <button className="btn w-full" disabled={!variant || unavailable || dropBlocked} onClick={() => {
            if (!variant) return;
            add({ productId: p.id, sku: variant.sku, qty: 1, name: p.name, color, size: variant.size, image: p.colorImages[color]?.[0] ? imageUrl(all.find((i) => i.id === p.colorImages[color]![0]) ?? p.mainImage) : imageUrl(p.mainImage), slug: p.slug });
            track("add_to_cart", { item_id: p.id, item_name: p.name, item_variant: variant.sku, value: view.price });
            setAdded(true);
          }}>{dropBlocked ? (live.phase === "upcoming" ? "Drop not open yet" : live.phase === "sold_out" ? "Sold out" : "Drop ended") : !size ? "Select a size" : unavailable ? "Sold out" : pre ? "Pre-order now" : "Add to cart"}</button>
          {added && <p role="status" className="text-sm">Added. <Link href="/cart" className="font-semibold underline">View cart</Link></p>}
        </div>

        {p.details.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{p.details.map((d) => <li key={d}>{d}</li>)}</ul>}
        {p.fit && <p className="text-sm text-muted">Fit: {p.fit}.</p>}
        {p.sizeChart ? (
          <details className="text-sm"><summary className="cursor-pointer font-semibold">Size guide (cm)</summary>
            <div className="mt-2 overflow-x-auto"><table className="w-full border border-line text-left"><thead className="bg-white"><tr>{p.sizeChart.columns.map((c) => <th key={c} className="border-b border-line p-2">{c}</th>)}</tr></thead>
              <tbody>{p.sizeChart.rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className="p-2">{c}</td>)}</tr>)}</tbody></table></div></details>
        ) : <p className="text-sm text-muted">Size guide coming soon.</p>}
      </div>
    </div>
  );
}
