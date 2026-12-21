import { NextResponse } from "next/server";
import { quoteCart, rateLimit } from "@margzjin/core";
import { getStore, fail, clientIp } from "@/lib/server";

export async function POST(req: Request) {
  try {
    if (!rateLimit(`quote:${clientIp(req)}`, 60, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const body = await req.json();
    if (body?.couponCode && !rateLimit(`coupon:${clientIp(req)}`, 15, 60_000)) return NextResponse.json({ error: "Too many coupon attempts. Wait a minute." }, { status: 429 });
    return NextResponse.json(await quoteCart(await getStore(), body));
  } catch (e) { return fail(e); }
}
