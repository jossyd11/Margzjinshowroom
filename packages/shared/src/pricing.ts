import type { Variant } from "./schemas";

export type PriceFields = Pick<Variant, "price" | "salePrice" | "saleStartsAt" | "saleEndsAt">;

export function isSaleActive(v: PriceFields, now: Date = new Date()): boolean {
  if (v.salePrice == null || v.salePrice >= v.price) return false;
  const t = now.getTime();
  if (v.saleStartsAt && t < Date.parse(v.saleStartsAt)) return false;
  if (v.saleEndsAt && t > Date.parse(v.saleEndsAt)) return false;
  return true;
}
/** Active price in kobo: salePrice only inside the sale window. */
export function activePrice(v: PriceFields, now: Date = new Date()): number {
  return isSaleActive(v, now) ? (v.salePrice as number) : v.price;
}
/** round((price − salePrice) / price × 100), 0 when no active sale. */
export function discountPercent(v: PriceFields, now: Date = new Date()): number {
  if (!isSaleActive(v, now)) return 0;
  return Math.round(((v.price - (v.salePrice as number)) / v.price) * 100);
}
export interface PriceView { price: number; original: number; percent: number; onSale: boolean }
export function priceView(v: PriceFields, now: Date = new Date()): PriceView {
  const onSale = isSaleActive(v, now);
  return { price: activePrice(v, now), original: v.price, percent: discountPercent(v, now), onSale };
}
/** Lowest active price across variants, for "From ₦x" display. */
export function lowestPrice(variants: PriceFields[], now: Date = new Date()): PriceView | undefined {
  let best: PriceView | undefined;
  for (const v of variants) {
    const p = priceView(v, now);
    if (!best || p.price < best.price) best = p;
  }
  return best;
}
