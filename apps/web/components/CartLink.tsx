"use client";
import Link from "next/link";
import { useCart } from "./cart";
export function CartLink() {
  const { count } = useCart();
  return <Link href="/cart" className="relative inline-flex min-h-11 items-center px-2 font-semibold" aria-label={`Cart, ${count} items`}>Cart{count > 0 && <span className="ml-1 rounded-full bg-accent px-2 text-xs text-white">{count}</span>}</Link>;
}
