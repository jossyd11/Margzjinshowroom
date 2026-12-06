import Image from "next/image";
import { notFound } from "next/navigation";
import { CATEGORIES, PRODUCT_STATUSES, formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/auth";
import { imageUrl } from "@/lib/format";
import { saveProduct, addImage, imageOp } from "../../actions";
import { Notice } from "../../Notice";

const local = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
const naira = (k?: number) => (k == null ? "" : String(k / 100));

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin();
  const { id } = await params; const { ok, err } = await searchParams;
  const p = await (await getStore()).getProduct(id); if (!p) notFound();
  const colors = [...new Set(p.variants.map((v) => v.color))];
  const images = [{ ...p.mainImage, main: true }, ...p.gallery.map((g) => ({ ...g, main: false }))];
  return (
    <div className="space-y-8"><div className="flex items-center justify-between"><h1 className="font-display text-3xl">{p.name}</h1><a className="underline" href={`/admin/products/${p.id}/models`}>3D models ({p.models.length})</a></div><Notice ok={ok} err={err} />
      <form action={saveProduct} className="space-y-6"><input type="hidden" name="id" value={p.id} />
        <section className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2"><label className="label" htmlFor="name">Name</label><input id="name" name="name" defaultValue={p.name} required className="input" /></div>
          <div><label className="label" htmlFor="category">Category</label><select id="category" name="category" defaultValue={p.category} className="input">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label" htmlFor="status">Status</label><select id="status" name="status" defaultValue={p.status} className="input">{PRODUCT_STATUSES.map((c) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}</select></div>
          <div className="md:col-span-2"><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" rows={3} defaultValue={p.description} className="input" /></div>
          <div className="md:col-span-2"><label className="label" htmlFor="details">Details (one per line)</label><textarea id="details" name="details" rows={4} defaultValue={p.details.join("\n")} className="input" /></div>
        </section>
        <section><h2 className="mb-2 font-semibold">Variants: price, sale and stock (₦)</h2>
          <p className="mb-2 text-xs text-muted">Sale price only applies inside the sale window (leave dates empty for always on). Discount % and the slashed price are derived automatically.</p>
          <div className="overflow-x-auto border border-line bg-white"><table className="w-full min-w-[800px] text-left text-sm"><thead className="border-b border-line text-muted"><tr><th className="p-2">SKU</th><th>Price</th><th>Sale price</th><th>Sale starts</th><th>Sale ends</th><th>Stock</th></tr></thead>
            <tbody>{p.variants.map((v, i) => <tr key={v.sku} className="border-b border-line last:border-0"><td className="p-2">{v.color} · {v.size}<br /><span className="text-xs text-muted">{v.sku}</span></td>
              <td><input name={`v${i}_price`} type="number" step="0.01" min={1} defaultValue={naira(v.price)} className="input !w-28" aria-label={`${v.sku} price`} /></td>
              <td><input name={`v${i}_sale`} type="number" step="0.01" min={0} defaultValue={naira(v.salePrice)} className="input !w-28" aria-label={`${v.sku} sale price`} /></td>
              <td><input name={`v${i}_start`} type="datetime-local" defaultValue={local(v.saleStartsAt)} className="input" aria-label={`${v.sku} sale start`} /></td>
              <td><input name={`v${i}_end`} type="datetime-local" defaultValue={local(v.saleEndsAt)} className="input" aria-label={`${v.sku} sale end`} /></td>
              <td><input name={`v${i}_stock`} type="number" min={0} defaultValue={v.stock} className="input !w-20" aria-label={`${v.sku} stock`} /></td></tr>)}</tbody></table></div>
        </section>
        <section><h2 className="mb-1 font-semibold">Size guide</h2><p className="mb-2 text-xs text-muted">Comma-separated. First line is the header. Take measurements from the real pattern, not the 3D model.</p>
          <textarea name="sizeChart" rows={5} className="input font-mono" placeholder={"Size, Waist, Hip, Rise, Inseam, Leg opening\nM, 76, 108, 30, 78, 24"} defaultValue={p.sizeChart ? [p.sizeChart.columns.join(", "), ...p.sizeChart.rows.map((r) => r.join(", "))].join("\n") : ""} /></section>
        <section className="grid gap-3 md:grid-cols-3"><h2 className="font-semibold md:col-span-3">Pre-order (use with status "preorder")</h2>
          <div><label className="label" htmlFor="preCap">Cap (units)</label><input id="preCap" name="preCap" type="number" min={0} defaultValue={p.preorder?.cap ?? ""} className="input" /></div>
          <div><label className="label" htmlFor="preShip">Ship date</label><input id="preShip" name="preShip" type="datetime-local" defaultValue={local(p.preorder?.shipDate)} className="input" /></div>
          <div><label className="label">Sold so far</label><p className="input bg-paper">{p.preorder?.sold ?? 0}</p></div>
          <div className="md:col-span-3"><label className="label" htmlFor="prePolicy">Refund and delay policy shown to customers</label><textarea id="prePolicy" name="prePolicy" rows={2} defaultValue={p.preorder?.policy} className="input" /></div></section>
        <section><h2 className="mb-2 font-semibold">Image alt text and colors</h2>
          <ul className="grid gap-3 md:grid-cols-2">{images.map((im) => <li key={im.id} className="flex gap-3 border border-line bg-white p-3"><span className="relative h-20 w-20 shrink-0"><Image src={imageUrl(im)} alt="" fill sizes="80px" className="object-cover" /></span>
            <div className="flex-1 space-y-2"><p className="text-xs text-muted">{im.main ? "MAIN · " : ""}id {im.id} · {im.path} · {im.width}×{im.height}</p>
              <input name={`alt_${im.id}`} defaultValue={im.alt} required aria-label="Alt text" className="input" />
              <select name={`color_${im.id}`} defaultValue={im.color ?? ""} aria-label="Color" className="input"><option value="">No specific color</option>{colors.map((c) => <option key={c}>{c}</option>)}</select></div></li>)}</ul></section>
        <button className="btn">Save changes</button>
      </form>

      <section className="space-y-3 border-t border-line pt-6"><h2 className="font-semibold">Image manager ({p.gallery.length}/8 gallery images)</h2>
        <ul className="flex flex-wrap gap-2">{p.gallery.map((g, i) => <li key={g.id} className="flex items-center gap-2 border border-line bg-white p-2 text-sm"><span>{i + 1}. {g.id}</span>
          {(["up", "main", "delete"] as const).map((op) => <form key={op} action={imageOp}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="imageId" value={g.id} /><input type="hidden" name="op" value={op} /><button className="underline">{op === "up" ? "Move up" : op === "main" ? "Set main" : "Delete"}</button></form>)}</li>)}</ul>
        <form action={addImage} className="grid items-end gap-2 md:grid-cols-4"><input type="hidden" name="id" value={p.id} />
          <div><label className="label" htmlFor="file">Add image</label><input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required className="input" /></div>
          <div><label className="label" htmlFor="alt">Alt text</label><input id="alt" name="alt" required className="input" /></div>
          <div><label className="label" htmlFor="color">Color</label><select id="color" name="color" className="input"><option value="">None</option>{colors.map((c) => <option key={c}>{c}</option>)}</select></div>
          <button className="btn">Upload</button></form>
        <p className="text-xs text-muted">Uploads are validated (JPEG/PNG/WebP, 8 MB), re-encoded to strip EXIF, resized to 1600 px and given a blur placeholder. Lowest price today: {formatNaira(Math.min(...p.variants.map((v) => v.price)))}.</p></section>
    </div>
  );
}
