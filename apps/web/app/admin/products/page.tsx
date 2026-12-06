import Link from "next/link";
import Image from "next/image";
import { formatNaira, lowestPrice } from "@margzjin/shared";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/auth";
import { imageUrl } from "@/lib/format";

export default async function Products() {
  await requireAdmin();
  const list = await (await getStore()).listProducts();
  return (
    <div className="space-y-4"><div className="flex items-center justify-between"><h1 className="font-display text-3xl">Products</h1><Link href="/admin/products/new" className="btn">New product</Link></div>
      <div className="overflow-x-auto border border-line bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-line text-muted"><tr><th className="p-3">Product</th><th>Status</th><th>Price</th><th>Stock</th><th>3D</th></tr></thead>
        <tbody>{list.map((p) => { const lp = lowestPrice(p.variants)!; return (
          <tr key={p.id} className="border-b border-line last:border-0"><td className="flex items-center gap-3 p-3"><span className="relative h-12 w-12 shrink-0 bg-paper"><Image src={imageUrl(p.mainImage)} alt="" fill sizes="48px" className="object-cover" /></span><Link className="font-semibold underline" href={`/admin/products/${p.id}`}>{p.name}</Link></td>
            <td className="capitalize">{p.status.replace("_", " ")}</td><td>{formatNaira(lp.price)}{lp.onSale && <span className="ml-1 text-accent">-{lp.percent}%</span>}</td><td>{p.variants.reduce((s, v) => s + v.stock, 0)}{p.preorder ? ` (pre-order ${p.preorder.sold}/${p.preorder.cap})` : ""}</td><td>{p.models.length ? <span className="bg-ink px-2 py-0.5 text-xs font-bold text-white">3D</span> : <span className="text-muted">-</span>}</td></tr>); })}</tbody></table></div>
    </div>
  );
}
