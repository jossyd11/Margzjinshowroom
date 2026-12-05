import { formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";
import { saveCoupon } from "../actions";
import { Notice } from "../Notice";

export default async function Coupons({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin(); const { ok, err } = await searchParams;
  const list = await (await getStore()).listCoupons();
  return (
    <div className="space-y-6"><h1 className="font-display text-3xl">Coupons</h1><Notice ok={ok} err={err} />
      <div className="overflow-x-auto border border-line bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-line text-muted"><tr><th className="p-3">Code</th><th>Discount</th><th>Min order</th><th>Used</th><th>Active</th></tr></thead>
        <tbody>{list.map((c) => <tr key={c.code} className="border-b border-line last:border-0"><td className="p-3 font-semibold">{c.code}</td><td>{c.percent ? `${c.percent}%` : formatNaira(c.fixed ?? 0)}</td><td>{c.minSubtotal ? formatNaira(c.minSubtotal) : "-"}</td><td>{c.used}{c.maxUses ? ` / ${c.maxUses}` : ""}</td><td>{c.active ? "Yes" : "No"}</td></tr>)}</tbody></table></div>
      <form action={saveCoupon} className="grid gap-3 border border-line bg-white p-4 md:grid-cols-4"><h2 className="font-semibold md:col-span-4">Add or update a coupon</h2>
        <div><label className="label" htmlFor="code">Code</label><input id="code" name="code" required className="input" /></div>
        <div><label className="label" htmlFor="percent">Percent off</label><input id="percent" name="percent" type="number" min={1} max={90} className="input" /></div>
        <div><label className="label" htmlFor="fixed">Or fixed (₦)</label><input id="fixed" name="fixed" type="number" min={1} className="input" /></div>
        <div><label className="label" htmlFor="min">Min order (₦)</label><input id="min" name="min" type="number" min={0} className="input" /></div>
        <div><label className="label" htmlFor="max">Max uses</label><input id="max" name="max" type="number" min={1} className="input" /></div>
        <div><label className="label" htmlFor="expires">Expires</label><input id="expires" name="expires" type="datetime-local" className="input" /></div>
        <label className="flex items-end gap-2 pb-3"><input type="checkbox" name="active" defaultChecked /> Active</label><button className="btn self-end">Save</button></form>
    </div>
  );
}
