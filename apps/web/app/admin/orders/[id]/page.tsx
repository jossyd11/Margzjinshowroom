import Link from "next/link";
import { notFound } from "next/navigation";
import { TRANSITIONS, formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { changeStatus, refund, reviewFlags } from "../../actions";
import { Notice } from "../../Notice";

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin();
  const { id } = await params; const { ok, err } = await searchParams;
  const o = await (await getStore()).getOrder(id); if (!o) notFound();
  const next = TRANSITIONS[o.status].filter((s) => s !== "paid" && s !== "refunded");
  const canRefund = TRANSITIONS[o.status].includes("refunded") && o.attempts.some((a) => a.status === "successful");
  return (
    <div className="space-y-6"><div className="flex items-center justify-between"><h1 className="font-display text-3xl">Order {o.id}</h1><span className="bg-ink px-3 py-1 text-sm font-bold uppercase text-white">{o.status}</span></div>
      <Notice ok={ok} err={err} />
      {o.flags.length > 0 && <div className="border border-accent bg-white p-4"><p className="font-semibold text-accent">Flagged for review</p><ul className="mt-1 list-disc pl-5 text-sm">{o.flags.map((f) => <li key={f}>{f}</li>)}</ul>
        <form action={reviewFlags} className="mt-3"><input type="hidden" name="id" value={o.id} /><button className="btn btn-outline">Mark reviewed</button></form></div>}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-2 border border-line bg-white p-4 text-sm"><h2 className="font-semibold">Customer</h2><p>{o.customer.name}<br />{o.customer.email}<br />{o.customer.phone}</p>
          <p>{o.address.line1}{o.address.landmark ? `, near ${o.address.landmark}` : ""}<br />{o.address.lga}, {o.address.state}</p>
          {o.isPreorder && <p className="font-semibold">Pre-order, ship {o.shipDate?.slice(0, 10)}</p>}
          <Link className="underline" href={`/admin/orders/${o.id}/packing`} target="_blank">Packing slip</Link></section>
        <section className="space-y-1 border border-line bg-white p-4 text-sm"><h2 className="font-semibold">Items</h2>
          {o.lines.map((l) => <p key={l.sku} className="flex justify-between"><span>{l.qty} × {l.name} ({l.color}, {l.size}) {l.discountPercent > 0 && <i className="text-muted">-{l.discountPercent}% at purchase</i>}</span><span>{formatNaira(l.unitPrice * l.qty)}</span></p>)}
          <p className="flex justify-between border-t border-line pt-1"><span>Delivery</span><span>{formatNaira(o.deliveryFee)}</span></p>
          {o.discount > 0 && <p className="flex justify-between"><span>Coupon {o.couponCode}</span><span>-{formatNaira(o.discount)}</span></p>}
          <p className="flex justify-between font-bold"><span>Total</span><span>{formatNaira(o.total)}</span></p></section>
      </div>
      {next.length > 0 && (
        <section className="space-y-3 border border-line bg-white p-4"><h2 className="font-semibold">Change status</h2>
          {next.map((to) => (
            <form key={to} action={changeStatus} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={o.id} /><input type="hidden" name="to" value={to} />
              {to === "shipped" && <><div><label className="label" htmlFor="carrier">Courier</label><input id="carrier" name="carrier" required defaultValue={o.tracking?.carrier} className="input" /></div><div><label className="label" htmlFor="number">Tracking number</label><input id="number" name="number" required defaultValue={o.tracking?.number} className="input" /></div><div><label className="label" htmlFor="url">Tracking URL (optional)</label><input id="url" name="url" type="url" className="input" /></div></>}
              <div><label className="label" htmlFor={`note-${to}`}>Note (optional)</label><input id={`note-${to}`} name="note" className="input" /></div><button className="btn capitalize">Mark {to}</button></form>))}
        </section>)}
      {canRefund && <form action={refund} className="flex flex-wrap items-end gap-2 border border-line bg-white p-4"><input type="hidden" name="id" value={o.id} /><div><label className="label" htmlFor="refund-note">Refund note</label><input id="refund-note" name="note" className="input" /></div><button className="btn btn-outline">Refund order</button><p className="w-full text-xs text-muted">Remita refunds are done in the Remita dashboard; this records it and restocks unshipped items.</p></form>}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="border border-line bg-white p-4 text-sm"><h2 className="font-semibold">Payment attempts</h2>{o.attempts.length === 0 && <p className="text-muted">None</p>}
          <ul className="mt-2 space-y-2">{o.attempts.map((a) => <li key={a.id}><b className="capitalize">{a.status}</b> via {a.provider} · {formatNaira(a.amount)}<br /><span className="text-muted">ref {a.reference}{a.rrr ? ` · RRR ${a.rrr}` : ""}</span></li>)}</ul></div>
        <div className="border border-line bg-white p-4 text-sm"><h2 className="font-semibold">History</h2><ol className="mt-2 space-y-1">{o.history.map((h, i) => <li key={i}>{fmtDateTime(h.at)} · <b className="capitalize">{h.status}</b> · {h.by}{h.note ? ` · ${h.note}` : ""}</li>)}</ol></div>
      </section>
    </div>
  );
}
