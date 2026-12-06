"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { StateLga } from "@/components/StateLga";
import { formatNaira, NG_PHONE } from "@margzjin/shared";
import { useCart } from "@/components/cart";
import { useQuote } from "@/components/useQuote";

export default function Checkout() {
  const { items, ready } = useCart();
  const [state, setState] = useState<string>("");
  const [coupon, setCoupon] = useState(""); const [appliedCoupon, setApplied] = useState("");
  const { quote, error: qErr, loading } = useQuote(items, ready, appliedCoupon, state);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [me, setMe] = useState<{ user: { email: string; name: string; phone?: string } | null; addresses: any[] } | null>(null);
  const [saved, setSaved] = useState<any>(null);
  useEffect(() => { fetch("/api/account/me").then((r) => r.json()).then(setMe).catch(() => undefined); }, []);
  useEffect(() => { if (quote) track("begin_checkout", { value: quote.subtotal, items: quote.lines.length }); }, [quote?.subtotal]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(undefined);
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "").trim();
    const fe: Record<string, string> = {};
    if (!NG_PHONE.test(v("phone"))) fe.phone = "Enter a valid Nigerian number, e.g. 08031234567";
    if (!state) fe.state = "Choose a state";
    setFieldErr(fe); if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        items: items.map((i) => ({ productId: i.productId, sku: i.sku, qty: i.qty })), email: v("email"), couponCode: appliedCoupon || undefined,
        newsletterOptIn: f.get("newsletter") === "on", acceptTerms: f.get("terms") === "on" ? true : undefined,
        address: { fullName: v("fullName"), phone: v("phone"), line1: v("line1"), landmark: v("landmark"), lga: v("lga"), state },
      }) });
      const j = await res.json();
      if (!res.ok) { setErr(j.error ?? "Could not place your order"); setBusy(false); return; }
      sessionStorage.setItem("mz-last-order", j.orderId);
      window.location.href = j.checkoutUrl;
    } catch { setErr("Network problem. Check your connection and try again."); setBusy(false); }
  }

  if (!me) return <p className="py-16 text-center text-muted" role="status">Loading checkout...</p>;
  if (ready && items.length === 0) return <div className="py-16 text-center"><p>Your cart is empty.</p><Link href="/shop" className="btn mt-4">Shop</Link></div>;
  return (
    <div className="grid gap-10 md:grid-cols-[1fr_380px]">
      <form onSubmit={submit} className="space-y-6" noValidate={false}>
        <h1 className="font-display text-3xl">Checkout</h1>
        <fieldset className="space-y-3"><legend className="mb-2 font-semibold">Contact</legend>
          <div><label className="label" htmlFor="email">Email (for your receipt and tracking)</label><input id="email" name="email" type="email" required autoComplete="email" defaultValue={me?.user?.email} className="input" /></div>
        </fieldset>
        <fieldset className="space-y-3" key={saved?.id ?? "new"}><legend className="mb-2 font-semibold">Delivery address</legend>
          {me && (me.addresses?.length ?? 0) > 0 && <div><label className="label" htmlFor="saved">Use a saved address</label><select id="saved" className="input" onChange={(e) => { const a = me.addresses.find((x) => x.id === e.target.value) ?? null; setSaved(a); setState(a?.state ?? ""); }}><option value="">Enter a new address</option>{me.addresses.map((a) => <option key={a.id} value={a.id}>{a.label || a.line1}, {a.lga}</option>)}</select></div>}
          <div><label className="label" htmlFor="fullName">Full name</label><input id="fullName" name="fullName" required minLength={2} defaultValue={saved?.fullName ?? me?.user?.name} autoComplete="name" className="input" /></div>
          <div><label className="label" htmlFor="phone">Phone</label><input id="phone" name="phone" required inputMode="tel" defaultValue={saved?.phone ?? me?.user?.phone} autoComplete="tel" placeholder="08031234567" className="input" />{fieldErr.phone && <p role="alert" className="mt-1 text-sm text-accent">{fieldErr.phone}</p>}</div>
          <div><label className="label" htmlFor="line1">Street address</label><input id="line1" name="line1" required minLength={3} defaultValue={saved?.line1} autoComplete="street-address" className="input" /></div>
          <div><label className="label" htmlFor="landmark">Landmark (helps the rider find you)</label><input id="landmark" name="landmark" defaultValue={saved?.landmark} className="input" placeholder="Opposite the filling station" /></div>
          <StateLga key={saved?.id ?? "new"} state={saved?.state ?? state} lga={saved?.lga} onState={setState} />
          {fieldErr.state && <p role="alert" className="mt-1 text-sm text-accent">{fieldErr.state}</p>}
        </fieldset>
        {quote?.isPreorder && (
          <div className="border border-ink bg-white p-4 text-sm"><p className="font-semibold">This is a pre-order</p>
            <p className="mt-1 text-muted">Estimated ship date {quote.shipDate ? new Date(quote.shipDate).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" }) : "to be confirmed"}. If we are delayed we will email you, and you may cancel for a full refund. See the <Link className="underline" href="/policies/preorder">pre-order policy</Link>.</p></div>)}
        <div className="space-y-2 text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" name="terms" required className="mt-1" /> I accept the <Link className="underline" href="/policies/terms">terms of sale</Link> and <Link className="underline" href="/policies/returns">returns policy</Link>.</label>
          <label className="flex items-start gap-2"><input type="checkbox" name="newsletter" className="mt-1" /> Email me news and offers (optional, unsubscribe any time).</label>
        </div>
        {err && <p role="alert" className="border border-accent bg-white p-3 text-sm text-accent">{err}</p>}
        <button className="btn w-full" disabled={busy || !quote || !state}>{busy ? "Redirecting to payment..." : quote && state ? `Pay ${formatNaira(quote.total)} with Remita` : "Choose your state to see the total"}</button>
        <p className="text-xs text-muted">You'll pay on Remita's secure page (card, bank transfer or USSD). Your order is confirmed only after we verify the payment.</p>
      </form>

      <aside className="h-fit space-y-4 border border-line bg-white p-5" aria-label="Order summary">
        <h2 className="font-semibold">Order summary</h2>
        {qErr && <p role="alert" className="text-sm text-accent">{qErr}</p>}
        <ul className="space-y-2 text-sm">{quote?.lines.map((l) => <li key={l.sku} className="flex justify-between gap-2"><span>{l.qty} × {l.name} ({l.color}, {l.size})</span><span>{formatNaira(l.unitPrice * l.qty)}</span></li>)}</ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setApplied(coupon.trim().toUpperCase()); }}>
          <label className="sr-only" htmlFor="coupon">Coupon code</label><input id="coupon" value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Coupon code" className="input" />
          <button className="btn btn-outline" type="submit">Apply</button></form>
        <dl className="space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{quote ? formatNaira(quote.subtotal) : "..."}</dd></div>
          {quote && quote.discount > 0 && <div className="flex justify-between text-accent"><dt>Coupon {quote.couponCode}</dt><dd>-{formatNaira(quote.discount)}</dd></div>}
          <div className="flex justify-between"><dt>Delivery</dt><dd>{quote?.deliveryFee != null ? formatNaira(quote.deliveryFee) : "Choose state"}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd>{quote && quote.deliveryFee != null ? formatNaira(quote.total) : loading ? "..." : "-"}</dd></div>
        </dl>
      </aside>
    </div>
  );
}
