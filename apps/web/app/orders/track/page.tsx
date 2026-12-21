import { formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Track your order", robots: { index: false } };

export default async function Track({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ref, email } = await searchParams;
  let order = ref && email ? await (await getStore()).getOrder(ref.trim().toUpperCase()) : undefined;
  if (order && order.customer.email.toLowerCase() !== email!.trim().toLowerCase()) order = undefined;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-3xl">Track your order</h1>
      <form className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <div><label className="label" htmlFor="ref">Order number</label><input id="ref" name="ref" defaultValue={ref} required className="input" placeholder="MZ..." /></div>
        <div><label className="label" htmlFor="email">Email used at checkout</label><input id="email" name="email" type="email" defaultValue={email} required className="input" /></div>
        <div className="flex items-end"><button className="btn w-full">Find order</button></div>
      </form>
      {ref && email && !order && <p role="alert" className="text-accent">We couldn't find an order matching those details.</p>}
      {order && (
        <div className="space-y-4 border border-line bg-white p-5">
          <div className="flex justify-between"><div><p className="text-sm text-muted">Order</p><p className="font-semibold">{order.id}</p></div><p className="h-fit bg-ink px-3 py-1 text-sm font-bold uppercase text-white">{order.status}</p></div>
          {order.tracking && <p className="text-sm">Courier: <b>{order.tracking.carrier}</b> · Tracking no: <b>{order.tracking.number}</b>{order.tracking.url && <> · <a className="underline" href={order.tracking.url}>Track</a></>}</p>}
          {order.isPreorder && order.shipDate && <p className="text-sm">Pre-order, estimated ship date {new Date(order.shipDate).toLocaleDateString("en-NG", { dateStyle: "long" })}</p>}
          <ul className="divide-y divide-line text-sm">{order.lines.map((l) => <li key={l.sku} className="flex justify-between py-2"><span>{l.qty} × {l.name} ({l.color}, {l.size})</span><span>{formatNaira(l.unitPrice * l.qty)}</span></li>)}</ul>
          <p className="text-right font-bold">Total {formatNaira(order.total)}</p>
          <ol className="space-y-1 border-t border-line pt-3 text-sm text-muted">{order.history.filter((h) => h.by === "system" || h.status !== "pending").map((h, i) => <li key={i}>{fmtDateTime(h.at)}: <span className="capitalize text-ink">{h.status}</span></li>)}</ol>
        </div>)}
    </div>
  );
}
