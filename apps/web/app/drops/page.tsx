import Link from "next/link";
import { dropState } from "@margzjin/core";
import { ProductCard } from "@/components/ProductCard";
import { getStore } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Limited drops" };

export default async function Drops() {
  const store = await getStore(); const now = new Date();
  const drops = (await store.listDrops()).filter((d) => Date.parse(d.endAt) > now.getTime() - 7 * 86400_000).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const items = (await Promise.all(drops.map(async (d) => ({ d, p: await store.getProduct(d.productId) })))).filter((x) => x.p && x.p.status === "limited_drop");
  return (
    <div className="space-y-6"><h1 className="font-display text-3xl">Limited drops</h1>
      {items.length === 0 ? <p className="py-10 text-center text-muted">No drops scheduled right now. <Link className="underline" href="/shop">Browse the shop</Link></p> :
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{items.map(({ d, p }) => { const st = dropState(d, now); return (
          <div key={d.id}><ProductCard p={p!} /><p className="mt-1 text-sm font-semibold capitalize text-accent">{st.phase.replace("_", " ")}{st.phase === "upcoming" ? ` · ${new Date(d.startAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}` : ""}</p></div>); })}</div>}
    </div>
  );
}
