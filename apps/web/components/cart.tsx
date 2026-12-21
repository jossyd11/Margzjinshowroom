"use client";
import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";

export interface CartItem { productId: string; sku: string; qty: number; name: string; color: string; size: string; image: string; slug: string }
interface Ctx { items: CartItem[]; count: number; add(i: CartItem): void; setQty(sku: string, productId: string, qty: number): void; remove(sku: string, productId: string): void; clear(): void; ready: boolean }
const C = createContext<Ctx | null>(null);
const KEY = "mz-cart-v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => { try { setItems(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { /* ignore */ } setReady(true); }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEY, JSON.stringify(items)); }, [items, ready]);
  const add = useCallback((i: CartItem) => setItems((p) => {
    const e = p.find((x) => x.sku === i.sku && x.productId === i.productId);
    return e ? p.map((x) => (x === e ? { ...x, qty: Math.min(10, x.qty + i.qty) } : x)) : [...p, i];
  }), []);
  const setQty = useCallback((sku: string, productId: string, qty: number) => setItems((p) => p.map((x) => (x.sku === sku && x.productId === productId ? { ...x, qty: Math.max(1, Math.min(10, qty)) } : x))), []);
  const remove = useCallback((sku: string, productId: string) => setItems((p) => p.filter((x) => !(x.sku === sku && x.productId === productId))), []);
  const clear = useCallback(() => setItems([]), []);
  return <C.Provider value={{ items, count: items.reduce((s, i) => s + i.qty, 0), add, setQty, remove, clear, ready }}>{children}</C.Provider>;
}
export function useCart() { const c = useContext(C); if (!c) throw new Error("CartProvider missing"); return c; }
