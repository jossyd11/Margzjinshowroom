import { formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";
import { fmtDate } from "@/lib/format";

export default async function Customers() {
  await requireAdmin();
  const store = await getStore();
  const [orders, subs] = await Promise.all([store.listOrders(), store.listSubscribers()]);
  const by = new Map<string, { name: string; email: string; phone: string; orders: number; spent: number }>();
  for (const o of orders) if (["paid", "processing", "shipped", "delivered"].includes(o.status)) {
    const c = by.get(o.customer.email) ?? { ...o.customer, orders: 0, spent: 0 }; c.orders++; c.spent += o.total; by.set(o.customer.email, c);
  }
  return (
    <div className="space-y-8"><section><h1 className="font-display text-3xl">Customers</h1>
      <div className="mt-3 overflow-x-auto border border-line bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-line text-muted"><tr><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Spent</th></tr></thead>
        <tbody>{[...by.values()].map((c) => <tr key={c.email} className="border-b border-line last:border-0"><td className="p-3">{c.name}</td><td>{c.email}</td><td>{c.phone}</td><td>{c.orders}</td><td>{formatNaira(c.spent)}</td></tr>)}</tbody></table></div></section>
      <section><h2 className="font-display text-2xl">Newsletter subscribers ({subs.filter((s) => !s.unsubscribed).length})</h2>
        <ul className="mt-3 divide-y divide-line border border-line bg-white text-sm">{subs.map((s) => <li key={s.email} className="flex justify-between p-3"><span>{s.email}</span><span className="text-muted">{s.source} · {fmtDate(s.createdAt)}</span></li>)}</ul></section></div>
  );
}
