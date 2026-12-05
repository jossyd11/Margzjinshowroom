import { NIGERIA_STATES } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";
import { saveDelivery } from "../actions";
import { Notice } from "../Notice";

export default async function Delivery({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin(); const { ok, err } = await searchParams;
  const fees = await (await getStore()).getDeliveryFees();
  return (
    <form action={saveDelivery} className="space-y-4"><h1 className="font-display text-3xl">Delivery fees by state (₦)</h1><Notice ok={ok} err={err} />
      <p className="text-sm text-muted">Placeholder fees. Confirm with your courier before launch.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{NIGERIA_STATES.map((s) => <div key={s}><label className="label" htmlFor={`fee_${s}`}>{s}</label><input id={`fee_${s}`} name={`fee_${s}`} type="number" min={0} step="0.01" defaultValue={(fees[s] ?? 0) / 100} required className="input" /></div>)}</div>
      <button className="btn">Save fees</button></form>
  );
}
