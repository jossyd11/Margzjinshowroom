import Link from "next/link";
import { ORDER_STATUSES, formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";
import { fmtDateTime } from "@/lib/format";

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireAdmin();
  const { status, q } = await searchParams;
  let orders = await (await getStore()).listOrders();
  if (status === "flagged") orders = orders.filter((o) => o.flags.length > 0); else if (status) orders = orders.filter((o) => o.status === status);
  if (q) { const n = q.toLowerCase(); orders = orders.filter((o) => `${o.id} ${o.customer.email} ${o.customer.name} ${o.customer.phone}`.toLowerCase().includes(n)); }
  return (
    <div className="space-y-4"><h1 className="font-display text-3xl">Orders</h1>
      <form className="flex flex-wrap gap-2"><input name="q" defaultValue={q} placeholder="Search ref, name, email, phone" className="input !w-72" aria-label="Search orders" />
        <select name="status" defaultValue={status ?? ""} className="input !w-48" aria-label="Status"><option value="">All statuses</option>{ORDER_STATUSES.map((s) => <option key={s}>{s}</option>)}<option value="flagged">flagged</option></select><button className="btn">Filter</button></form>
      <div className="overflow-x-auto border border-line bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-line text-muted"><tr><th className="p-3">Order</th><th>Date</th><th>Customer</th><th>State</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>{orders.map((o) => <tr key={o.id} className="border-b border-line last:border-0"><td className="p-3"><Link className="font-semibold underline" href={`/admin/orders/${o.id}`}>{o.id}</Link>{o.isPreorder && <span className="ml-2 text-xs">PRE</span>}</td><td>{fmtDateTime(o.createdAt)}</td><td>{o.customer.name}</td><td>{o.address.state}</td><td>{formatNaira(o.total)}</td>
          <td><span className="font-semibold capitalize">{o.status}</span>{o.flags.length > 0 && <span className="ml-2 bg-accent px-1.5 text-xs text-white">FLAG</span>}</td></tr>)}</tbody></table>
        {orders.length === 0 && <p className="p-6 text-center text-muted">No orders.</p>}</div>
    </div>
  );
}
