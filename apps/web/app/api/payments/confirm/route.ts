import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmPayment, rateLimit } from "@margzjin/core";
import { getStore, getProviders, fail, clientIp } from "@/lib/server";

const Body = z.object({ orderId: z.string().max(60).optional(), rrr: z.string().regex(/^\d{6,20}$/).optional() }).refine((b) => b.orderId || b.rrr);

/** Called by the return page. It only TRIGGERS a server-side gateway status check; the browser never decides payment status. */
export async function POST(req: Request) {
  try {
    if (!rateLimit(`confirm:${clientIp(req)}`, 30, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const b = Body.parse(await req.json());
    const r = await confirmPayment(await getStore(), getProviders().all, b);
    return NextResponse.json({ orderId: r.orderId, status: r.status, result: r.result });
  } catch (e) { if (e instanceof z.ZodError) return NextResponse.json({ error: "Bad request" }, { status: 400 }); return fail(e); }
}
