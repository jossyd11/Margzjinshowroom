import Image from "next/image";
import Link from "next/link";
import { lowestPrice, type Product } from "@margzjin/shared";
import { Price } from "./Price";
import { imageUrl } from "@/lib/format";

export function ProductCard({ p, priority = false }: { p: Product; priority?: boolean }) {
  const price = lowestPrice(p.variants)!;
  const total = p.variants.reduce((s, v) => s + v.stock, 0);
  const soldOut = p.status !== "preorder" && total === 0;
  const second = p.gallery[0];
  const colors = [...new Set(p.variants.map((v) => v.color))];
  return (
    <Link href={`/product/${p.slug}`} className="group block">
      <div className="relative aspect-square overflow-hidden bg-white">
        <Image src={imageUrl(p.mainImage)} alt={p.mainImage.alt} fill sizes="(max-width:640px) 50vw, 25vw" priority={priority}
          placeholder={p.mainImage.blur ? "blur" : "empty"} blurDataURL={p.mainImage.blur} className="object-cover transition-opacity duration-300 group-hover:opacity-0" />
        {second && <Image src={imageUrl(second)} alt="" fill sizes="(max-width:640px) 50vw, 25vw" className="object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100" />}
        <div className="absolute left-2 top-2 flex gap-1">
          {price.onSale && <span className="bg-accent px-2 py-1 text-xs font-bold text-white">-{price.percent}%</span>}
          {p.status === "preorder" && <span className="bg-ink px-2 py-1 text-xs font-bold text-white">PRE-ORDER</span>}
          {soldOut && <span className="bg-muted px-2 py-1 text-xs font-bold text-white">SOLD OUT</span>}
        </div>
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="font-medium">{p.name}</h3>
        <p className="text-sm text-muted">{colors.length} color{colors.length > 1 ? "s" : ""} · {p.category}</p>
        <Price view={price} />
      </div>
    </Link>
  );
}
