import Link from "next/link";
import type { Metadata } from "next";
import { CATEGORIES, lowestPrice } from "@margzjin/shared";
import { ProductCard } from "@/components/ProductCard";
import { getStore } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shop" };

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { category, q, sort, color, size, max } = sp;
  let list = await getStore()
    .then((s) => s.listProducts())
    .then((ps) => ps.filter((p) => p.status === "published" || p.status === "preorder"))
    .catch(() => [] as Awaited<ReturnType<Awaited<ReturnType<typeof getStore>>["listProducts"]>>);
  if (category) list = list.filter((p) => p.category === category);
  if (q) { const n = q.toLowerCase(); list = list.filter((p) => `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(n)); }
  if (color) list = list.filter((p) => p.variants.some((v) => v.color === color));
  if (size) list = list.filter((p) => p.variants.some((v) => v.size === size && (p.status === "preorder" || v.stock > 0)));
  if (max && Number(max) > 0) list = list.filter((p) => lowestPrice(p.variants)!.price <= Number(max) * 100);
  const price = (p: (typeof list)[number]) => lowestPrice(p.variants)!.price;
  if (sort === "price-asc") list.sort((a, b) => price(a) - price(b));
  else if (sort === "price-desc") list.sort((a, b) => price(b) - price(a));
  else list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const all = await getStore()
    .then((s) => s.listProducts())
    .then((ps) => ps.filter((p) => p.status === "published" || p.status === "preorder"))
    .catch(() => [] as typeof list);
  const colors = [...new Set(all.flatMap((p) => p.variants.map((v) => v.color)))];
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl">{category ?? "All products"}</h1>
      <form className="grid grid-cols-2 gap-3 md:grid-cols-6" role="search">
        <div className="col-span-2"><label className="label" htmlFor="q">Search</label><input id="q" name="q" defaultValue={q} className="input" placeholder="Joggers, olive..." /></div>
        <div><label className="label" htmlFor="category">Category</label><select id="category" name="category" defaultValue={category ?? ""} className="input"><option value="">All</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="label" htmlFor="color">Color</label><select id="color" name="color" defaultValue={color ?? ""} className="input"><option value="">Any</option>{colors.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="label" htmlFor="size">Size</label><select id="size" name="size" defaultValue={size ?? ""} className="input"><option value="">Any</option>{["S", "M", "L", "XL"].map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="label" htmlFor="sort">Sort</label><select id="sort" name="sort" defaultValue={sort ?? ""} className="input"><option value="">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></div>
        <div><label className="label" htmlFor="max">Max price (₦)</label><input id="max" name="max" type="number" min={0} step={1000} defaultValue={max} className="input" /></div>
        <div className="flex items-end gap-2"><button className="btn">Apply</button><Link href="/shop" className="btn btn-outline">Reset</Link></div>
      </form>
      {list.length === 0 ? <p className="py-12 text-center text-muted">No products match. <Link className="underline" href="/shop">Clear filters</Link></p>
        : <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{list.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} />)}</div>}
    </div>
  );
}
