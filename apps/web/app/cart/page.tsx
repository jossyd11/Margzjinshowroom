"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formatNaira } from "@margzjin/shared";
import { useCart } from "@/components/cart";
import { useQuote } from "@/components/useQuote";

export default function CartPage() {
  const { items, ready, setQty, remove } = useCart();
  const { quote, error, loading } = useQuote(items, ready);
  const [busyHint] = useState(false);
  if (ready && items.length === 0) return <div className="py-16 text-center"><h1 className="font-display text-3xl">Your cart is empty</h1><Link href="/shop" className="btn mt-6">Start shopping</Link></div>;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl">Your cart</h1>
      {error && <p role="alert" className="border border-accent bg-white p-3 text-sm text-accent">{error}. Remove the item or adjust the quantity to continue.</p>}
      <ul className="divide-y divide-line border-y border-line">
        {items.map((i) => {
          const l = quote?.lines.find((x) => x.sku === i.sku && x.productId === i.productId);
          return (
            <li key={i.productId + i.sku} className="flex gap-4 py-4">
              <Link href={`/product/${i.slug}`} className="relative h-24 w-24 shrink-0 bg-white"><Image src={i.image} alt={i.name} fill sizes="96px" className="object-cover" /></Link>
              <div className="flex-1 space-y-1">
                <p className="font-medium">{i.name}</p><p className="text-sm text-muted">{i.color} · {i.size}{l?.preorder ? " · Pre-order" : ""}</p>
                {l && <p className="text-sm">{formatNaira(l.unitPrice)}{l.discountPercent > 0 && <> <s className="text-muted">{formatNaira(l.originalPrice)}</s> <b className="text-accent">-{l.discountPercent}%</b></>}</p>}
                <div className="flex items-center gap-3 pt-1">
                  <label className="sr-only" htmlFor={`q-${i.sku}`}>Quantity</label>
                  <select id={`q-${i.sku}`} value={i.qty} onChange={(e) => setQty(i.sku, i.productId, Number(e.target.value))} className="input !w-20">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}</select>
                  <button className="text-sm underline" onClick={() => remove(i.sku, i.productId)}>Remove</button>
                </div>
              </div>
              {l && <p className="font-semibold">{formatNaira(l.unitPrice * l.qty)}</p>}
            </li>
          );
        })}
      </ul>
      <div className="ml-auto max-w-sm space-y-2">
        <div className="flex justify-between text-lg font-semibold"><span>Subtotal</span><span>{quote ? formatNaira(quote.subtotal) : loading || busyHint ? "..." : "-"}</span></div>
        <p className="text-sm text-muted">Delivery fee and coupons are applied at checkout.</p>
        <Link href="/checkout" aria-disabled={!!error || !quote} className={`btn w-full ${error || !quote ? "pointer-events-none opacity-40" : ""}`}>Checkout</Link>
      </div>
    </div>
  );
}
