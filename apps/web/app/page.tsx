import Image from "next/image";
import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { getStore } from "@/lib/server";
import { CATEGORIES } from "@margzjin/shared";

export const dynamic = "force-dynamic";

export default async function Home() {
  // Catch store errors (e.g. first cold start on serverless) and render the page without products
  // rather than crashing to the error boundary.
  const products = await getStore()
    .then((s) => s.listProducts())
    .then((ps) => ps.filter((p) => p.status === "published" || p.status === "preorder"))
    .catch(() => []);

  return (
    <div className="space-y-14">
      <section className="grid items-center gap-6 md:grid-cols-2">
        <div className="space-y-5">
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">Fleece season</p>
          <h1 className="font-display text-4xl leading-tight md:text-6xl">
            Heavyweight joggers. Relaxed fit. Built for Lagos evenings.
          </h1>
          <p className="max-w-md text-muted">
            Brushed fleece, flat drawcord, slanted pockets. Pick your color, we deliver nationwide.
          </p>
          <div className="flex gap-3">
            <Link href="/shop" className="btn">Shop joggers</Link>
            <Link href="/shop?category=Joggers" className="btn btn-outline">View all colors</Link>
          </div>
        </div>
        <div className="relative aspect-[4/5] overflow-hidden bg-white">
          <Image
            src="/products/showroom.jpg"
            alt="MARGZJIN fleece joggers on the showroom rack in several colors"
            fill priority sizes="(max-width:768px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      </section>

      <section aria-labelledby="new">
        <div className="mb-5 flex items-end justify-between">
          <h2 id="new" className="font-display text-2xl">New in</h2>
          <Link href="/shop" className="text-sm underline">See all</Link>
        </div>
        {products.length > 0
          ? <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{products.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 2} />)}</div>
          : <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {[1, 2, 3, 4].map((i) => <div key={i} className="animate-pulse"><div className="aspect-square bg-line" /><div className="mt-3 h-4 w-3/4 bg-line" /><div className="mt-2 h-4 w-1/2 bg-line" /></div>)}
            </div>}
      </section>

      <section className="grid gap-3 text-sm md:grid-cols-3">
        {[
          ["Nationwide delivery", "All 36 states and the FCT. Fees shown before you pay."],
          ["Secure payment", "Pay by card, bank transfer or USSD on Remita's hosted page."],
          ["Pre-orders and drops", "Limited colors ship on set dates. Clear policy at checkout."],
        ].map(([t, d]) => (
          <div key={t} className="border border-line bg-white p-5">
            <p className="font-semibold">{t}</p>
            <p className="mt-1 text-muted">{d}</p>
          </div>
        ))}
      </section>

      <nav aria-label="Categories" className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <Link key={c} href={`/shop?category=${encodeURIComponent(c)}`} className="border border-line bg-white px-4 py-2 text-sm">{c}</Link>
        ))}
      </nav>
    </div>
  );
}
