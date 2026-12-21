"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart";
import { trackOnce } from "@/lib/analytics";

type R = { status: string; result: string; orderId: string; total?: number; items?: number; guest?: boolean; email?: string };
export function ReturnStatus({ orderId, rrr }: { orderId?: string; rrr?: string }) {
  const [r, setR] = useState<R>();
  const [err, setErr] = useState<string>();
  const [tries, setTries] = useState(0);
  const { clear } = useCart();
  useEffect(() => {
    if (!orderId && !rrr) { setErr("We could not find your order reference."); return; }
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/payments/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, rrr }) });
        const j = await res.json(); if (!live) return;
        if (!res.ok) { setErr(j.error ?? "Could not check your payment"); return; }
        setR(j); if (j.status !== "pending" && j.result !== "failed") clear();
        if (j.total != null && (j.status === "paid" || j.result === "already_paid")) trackOnce(`purchase-${j.orderId}`, "purchase", { transaction_id: j.orderId, value: j.total / 100, currency: "NGN", items: j.items });
        if (j.result === "pending" && tries < 6) setTimeout(() => live && setTries((t) => t + 1), 4000);
      } catch { if (live) setErr("Network problem while checking your payment. Your order is safe; refresh to check again."); }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);

  const id = r?.orderId ?? orderId;
  const paid = r && (r.status === "paid" || ["processing", "shipped", "delivered"].includes(r.status));
  return (
    <div className="mx-auto max-w-lg space-y-4 py-10 text-center" aria-live="polite">
      {err ? <><h1 className="font-display text-3xl">Something went wrong</h1><p className="text-muted">{err}</p></>
        : !r ? <><h1 className="font-display text-3xl">Checking your payment...</h1><p className="text-muted">Please don't close this page.</p></>
        : paid ? <><h1 className="font-display text-3xl">Thank you! Payment confirmed</h1><p className="text-muted">Order <b>{id}</b> is confirmed. We've emailed your receipt.</p></>
        : r.result === "failed" ? <><h1 className="font-display text-3xl">Payment was not successful</h1><p className="text-muted">You have not been charged for order {id}. Your cart is still saved, so you can try again.</p><Link className="btn" href="/checkout">Try again</Link></>
        : r.result === "flagged" ? <><h1 className="font-display text-3xl">We're reviewing your payment</h1><p className="text-muted">Order {id} needs a quick manual check. We'll email you soon. Keep your payment receipt handy.</p></>
        : <><h1 className="font-display text-3xl">Waiting for confirmation</h1><p className="text-muted">Order {id} is awaiting confirmation from Remita. If you've paid, you'll get an email as soon as it's confirmed, even if you leave this page.</p><button className="btn btn-outline" onClick={() => setTries((t) => t + 1)}>Check again</button></>}
      {id && !err && <p><Link className="underline" href="/orders/track">Track this order</Link></p>}
      {paid && r?.guest && <p className="border border-line bg-white p-3 text-sm">Want faster checkout and order history? <Link className="font-semibold underline" href="/account/signup?next=/account">Create an account</Link> with {r.email ?? "your email"}.</p>}
      <p><Link className="underline" href="/shop">Continue shopping</Link></p>
    </div>
  );
}
