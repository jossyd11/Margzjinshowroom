import { NextResponse } from "next/server";
import { subscribeNewsletter, rateLimit } from "@margzjin/core";
import { getStore, fail, clientIp } from "@/lib/server";

export async function POST(req: Request) {
  try {
    if (!rateLimit(`nl:${clientIp(req)}`, 5, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const b = await req.json();
    if (b?.consent !== true) return NextResponse.json({ error: "Please tick the consent box" }, { status: 400 });
    const r = await subscribeNewsletter(await getStore(), String(b.email ?? ""), String(b.source ?? "web").slice(0, 30));
    return NextResponse.json({ ok: true, created: r.created });
  } catch (e) { return fail(e); }
}
