import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { reconcilePending } from "@margzjin/core";
import { getStore, getProviders, fail } from "@/lib/server";

/** Protect with CRON_SHARED_SECRET: `Authorization: Bearer <secret>`. Call every few minutes from a scheduler. */
export async function POST(req: Request) {
  try {
    const secret = process.env.CRON_SHARED_SECRET;
    const got = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const minutes = Number(process.env.PENDING_ORDER_RECONCILE_MINUTES ?? 10);
    return NextResponse.json(await reconcilePending(await getStore(), getProviders().all, { minutes }));
  } catch (e) { return fail(e); }
}
