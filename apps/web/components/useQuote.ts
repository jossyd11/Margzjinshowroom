"use client";
import { useEffect, useState } from "react";
import type { CartItem } from "./cart";

export interface Quote {
  lines: { productId: string; sku: string; name: string; color: string; size: string; qty: number; unitPrice: number; originalPrice: number; discountPercent: number; preorder: boolean }[];
  subtotal: number; discount: number; couponCode?: string; deliveryFee: number | null; total: number; isPreorder: boolean; shipDate?: string;
}
/** Server-computed prices for display. The browser never decides money. */
export function useQuote(items: CartItem[], ready: boolean, couponCode?: string, state?: string) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const key = JSON.stringify([items.map((i) => [i.productId, i.sku, i.qty]), couponCode, state]);
  useEffect(() => {
    if (!ready) return;
    if (items.length === 0) { setQuote(null); setError(undefined); return; }
    let live = true; setLoading(true);
    fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: items.map((i) => ({ productId: i.productId, sku: i.sku, qty: i.qty })), couponCode: couponCode || undefined, state: state || undefined }) })
      .then(async (r) => { const j = await r.json(); if (!live) return; if (r.ok) { setQuote(j); setError(undefined); } else { setError(j.error); setQuote(null); } })
      .catch(() => live && setError("Could not load prices")).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);
  return { quote, error, loading };
}
