import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductBuy } from "@/components/ProductBuy";
import { getStore, siteUrl } from "@/lib/server";
import { imageUrl } from "@/lib/format";
import { lowestPrice, priceView } from "@margzjin/shared";
import { dropState } from "@margzjin/core";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const p = await (await getStore()).getProduct(slug);
  return p && (p.status === "published" || p.status === "preorder" || p.status === "sold_out" || p.status === "limited_drop") ? p : undefined;
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return {};
  return {
    title: p.name, description: p.description.slice(0, 155), alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title: p.name, description: p.description.slice(0, 155), images: [{ url: imageUrl(p.mainImage), width: p.mainImage.width, height: p.mainImage.height, alt: p.mainImage.alt }] },
  };
}
export default async function ProductPage({ params }: Props) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const lp = lowestPrice(p.variants)!;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description,
    image: [p.mainImage, ...p.gallery].map((i) => siteUrl() + imageUrl(i)), brand: { "@type": "Brand", name: "MARGZJIN" }, category: p.category,
    offers: p.variants.map((v) => ({
      "@type": "Offer", sku: v.sku, priceCurrency: "NGN", price: (priceView(v).price / 100).toFixed(2), url: `${siteUrl()}/product/${p.slug}`,
      availability: p.status === "preorder" ? "https://schema.org/PreOrder" : p.status === "limited_drop" ? "https://schema.org/LimitedAvailability" : v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    })),
  };
  void lp;
  const d = p.status === "limited_drop" ? await (await getStore()).getDropByProduct(p.id) : undefined;
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <ProductBuy p={p} {...(d ? { drop: { id: d.id, snap: dropState(d) } } : {})} />
  </>);
}
