import { formatNaira } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";

export default async function Dashboard() {
  await requireAdmin();
  const store = await getStore();
  const [orders, products, subs] = await Promise.all([store.listOrders(), store.listProducts(), store.listSubscribers()]);
  const paidStates = ["paid", "processing", "shipped", "delivered"];
  const paid = orders.filter((o) => paidStates.includes(o.status));
  const revenue = paid.reduce((s, o) => s + o.total, 0);
  const units = paid.reduce((s, o) => s + o.lines.reduce((a, l) => a + l.qty, 0), 0);
  const flagged = orders.filter((o) => o.flags.length > 0);
  const lowStock = products.flatMap((p) => p.variants.filter((v) => v.stock <= 3 && p.status === "published").map((v) => `${p.name} ${v.color} ${v.size} (${v.stock})`));
  const stats: [string, string][] = [
    ["Revenue (paid orders)", formatNaira(revenue)], ["Paid orders", String(paid.length)], ["Units sold", String(units)],
    ["Awaiting payment", String(orders.filter((o) => o.status === "pending").length)], ["Needs action (paid, not shipped)", String(orders.filter((o) => o.status === "paid" || o.status === "processing").length)],
    ["Flagged for review", String(flagged.length)], ["Newsletter subscribers", String(subs.length)], ["Average order", paid.length ? formatNaira(Math.round(revenue / paid.length)) : "-"],
  ];
  return (
    <div className="space-y-6"><h1 className="font-display text-3xl">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([k, v]) => <div key={k} className="border border-line bg-white p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 text-xl font-bold">{v}</p></div>)}</div>
      {flagged.length > 0 && <div className="border border-accent bg-white p-4"><p className="font-semibold text-accent">Orders needing review</p><ul className="mt-2 text-sm">{flagged.map((o) => <li key={o.id}><a className="underline" href={`/admin/orders/${o.id}`}>{o.id}</a>: {o.flags.join(", ")}</li>)}</ul></div>}
      {lowStock.length > 0 && <div className="border border-line bg-white p-4"><p className="font-semibold">Low stock</p><p className="mt-1 text-sm text-muted">{lowStock.join(" · ")}</p></div>}
    </div>
  );
}
