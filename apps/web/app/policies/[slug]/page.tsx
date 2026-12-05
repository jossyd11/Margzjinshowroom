import { notFound } from "next/navigation";

const P: Record<string, { title: string; body: string[] }> = {
  shipping: { title: "Shipping policy", body: ["We deliver to all 36 states and the FCT. The delivery fee is shown at checkout and depends on your state.", "Lagos orders usually arrive in 1-3 working days; other states in 3-7 working days after dispatch. You will receive an email with the courier and tracking number when your order ships."] },
  returns: { title: "Returns and exchanges", body: ["If your item arrives faulty or wrong, contact us within 3 days of delivery with photos and we will exchange or refund it.", "Items must be unworn, unwashed and with tags for size exchanges. Refunds go back through the original payment method."] },
  preorder: { title: "Pre-order policy", body: ["Pre-order items are produced after the cap is reached and ship on the date shown on the product page.", "If we are delayed we will email you with a new date. You may then cancel for a full refund."] },
  privacy: { title: "Privacy policy", body: ["We collect your name, email, phone and delivery address to fulfil your order. We collect your email for marketing only if you tick the consent box, and you can unsubscribe at any time.", "To request deletion of your data, email our support address."] },
  terms: { title: "Terms of sale", body: ["Prices are in Nigerian naira. An order is confirmed only after your payment has been verified.", "Stock is allocated when payment is confirmed. If an item sells out while you were paying, we will refund you or offer an exchange."] },
};
export default async function Policy({ params }: { params: Promise<{ slug: string }> }) {
  const p = P[(await params).slug]; if (!p) notFound();
  return <article className="mx-auto max-w-2xl space-y-4"><h1 className="font-display text-3xl">{p.title}</h1>{p.body.map((b) => <p key={b} className="text-muted">{b}</p>)}
    <p className="border border-line bg-white p-3 text-xs text-muted">Draft text. Have a lawyer review it before launch (NDPA compliance, consumer protection).</p></article>;
}
