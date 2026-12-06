import { NextResponse } from "next/server";
import { createOrder, startPayment, subscribeNewsletter, rateLimit } from "@margzjin/core";
import { getStore, getProviders, fail, clientIp, siteUrl } from "@/lib/server";
import { getSession } from "@/lib/auth";

/** Body: items (productId, sku, qty), email, address, couponCode, newsletterOptIn, acceptTerms. Never prices or totals. */
export async function POST(req: Request) {
  try {
    if (!rateLimit(`checkout:${clientIp(req)}`, 10, 60_000)) return NextResponse.json({ error: "Too many attempts. Wait a minute and retry." }, { status: 429 });
    const store = await getStore();
    const body = await req.json();
    const session = await getSession();
    const order = await createOrder(store, body, new Date(), { uid: session?.uid });
    if (order.newsletterOptIn) await subscribeNewsletter(store, order.customer.email, "checkout").catch(() => undefined);
    const { active } = getProviders();
    const base = process.env.REMITA_RETURN_URL ?? `${siteUrl()}/checkout/return`;
    const pay = await startPayment(store, active, order.id, `${base}?order=${order.id}`);
    return NextResponse.json({ orderId: order.id, total: order.total, checkoutUrl: pay.checkoutUrl });
  } catch (e) { return fail(e); }
}
