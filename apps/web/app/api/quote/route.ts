import { NextResponse } from "next/server";
import { quoteCart, rateLimit } from "@margzjin/core";
import { getStore, fail, clientIp } from "@/lib/server";

export async function POST(req: Request) {
  try {
    if (!rateLimit(`quote:${clientIp(req)}`, 60, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    return NextResponse.json(await quoteCart(await getStore(), await req.json()));
  } catch (e) { return fail(e); }
}
