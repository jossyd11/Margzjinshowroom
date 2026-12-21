import { dropState } from "@margzjin/core";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/auth";
import { saveDrop } from "../actions";
import { Notice } from "../Notice";

const local = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
export default async function Drops({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin(); const { ok, err } = await searchParams;
  const store = await getStore(); const [drops, products] = await Promise.all([store.listDrops(), store.listProducts()]);
  return (
    <div className="space-y-6"><h1 className="font-display text-3xl">Limited drops</h1><Notice ok={ok} err={err} />
      <p className="text-sm text-muted">Times are UTC. Start and end are enforced on the server. Units are held for {process.env.CART_HOLD_MINUTES ?? 10} minutes while a customer pays.</p>
      <div className="overflow-x-auto border border-line bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-line text-muted"><tr><th className="p-3">Drop</th><th>Product</th><th>Phase</th><th>Units left</th><th>Opens</th><th>Closes</th><th>Notify list</th></tr></thead>
        <tbody>{await Promise.all(drops.map(async (d) => <tr key={d.id} className="border-b border-line last:border-0"><td className="p-3 font-semibold">{d.id}</td><td>{products.find((p) => p.id === d.productId)?.name}</td><td className="capitalize">{dropState(d).phase.replace("_", " ")}</td><td>{d.unitsLeft}/{d.totalUnits}</td><td>{local(d.startAt).replace("T", " ")}</td><td>{local(d.endAt).replace("T", " ")}</td><td>{(await store.listDropNotify(d.id)).length}</td></tr>))}</tbody></table>
        {drops.length === 0 && <p className="p-6 text-center text-muted">No drops yet.</p>}</div>
      <form action={saveDrop} className="grid gap-3 border border-line bg-white p-4 md:grid-cols-3"><h2 className="font-semibold md:col-span-3">Create or update a drop</h2>
        <div><label className="label" htmlFor="productId">Product</label><select id="productId" name="productId" required className="input">{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status})</option>)}</select></div>
        <div><label className="label" htmlFor="id">Drop id (letters, digits, dashes; reuse to edit)</label><input id="id" name="id" pattern="[a-z0-9-]+" placeholder="olive-drop-1" className="input" /></div>
        <div><label className="label" htmlFor="totalUnits">Total units</label><input id="totalUnits" name="totalUnits" type="number" min={1} required className="input" /></div>
        <div><label className="label" htmlFor="startAt">Starts (UTC)</label><input id="startAt" name="startAt" type="datetime-local" required className="input" /></div>
        <div><label className="label" htmlFor="endAt">Ends (UTC)</label><input id="endAt" name="endAt" type="datetime-local" required className="input" /></div>
        <div><label className="label" htmlFor="maxPerCustomer">Max per customer</label><input id="maxPerCustomer" name="maxPerCustomer" type="number" min={1} defaultValue={2} required className="input" /></div>
        <button className="btn md:w-40">Save drop</button></form>
    </div>
  );
}
