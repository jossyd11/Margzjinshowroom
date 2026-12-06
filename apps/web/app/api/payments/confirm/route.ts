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
    const store = await getStore();
    const r = await confirmPayment(store, getProviders().all, b);
    const paid = r.status === "paid" || r.result === "already_paid";
    const o = paid ? await store.getOrder(r.orderId) : undefined;
    return NextResponse.json({ orderId: r.orderId, status: r.status, result: r.result, ...(o ? { total: o.total, items: o.lines.reduce((n, l) => n + l.qty, 0), guest: !o.uid, email: o.customer.email } : {}) });
  } catch (e) { if (e instanceof z.ZodError) return NextResponse.json({ error: "Bad request" }, { status: 400 }); return fail(e); }
}
