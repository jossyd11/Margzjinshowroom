import { notFound } from "next/navigation";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";

export default async function Packing({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const o = await (await getStore()).getOrder((await params).id); if (!o) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-4 bg-white p-8 text-black">
      <h1 className="font-display text-2xl font-bold tracking-widest">MARGZJIN</h1><p className="text-sm">Packing slip · Order <b>{o.id}</b></p>
      <div className="text-sm"><p className="font-semibold">Ship to</p><p>{o.address.fullName}<br />{o.address.line1}{o.address.landmark ? ` (near ${o.address.landmark})` : ""}<br />{o.address.lga}, {o.address.state}<br />Tel {o.address.phone}</p></div>
      <table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="py-1">Qty</th><th>Item</th><th>SKU</th></tr></thead><tbody>{o.lines.map((l) => <tr key={l.sku} className="border-b"><td className="py-1">{l.qty}</td><td>{l.name} · {l.color} · {l.size}</td><td>{l.sku}</td></tr>)}</tbody></table>
      <p className="text-xs print:hidden">Use your browser's Print (Ctrl/Cmd+P).</p>
    </div>
  );
}
