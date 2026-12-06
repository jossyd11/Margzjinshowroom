import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { reconcilePending, releaseExpiredHolds, sendDropNotifications } from "@margzjin/core";
import { getStore, getProviders, fail } from "@/lib/server";

/** Protect with CRON_SHARED_SECRET: `Authorization: Bearer <secret>`. Call every few minutes from a scheduler. */
export async function POST(req: Request) {
  try {
    const secret = process.env.CRON_SHARED_SECRET;
    const got = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const minutes = Number(process.env.PENDING_ORDER_RECONCILE_MINUTES ?? 10);
    const store = await getStore(); const providers = getProviders().all;
    const holdsReleased = await releaseExpiredHolds(store, providers);
    const reconciled = await reconcilePending(store, providers, { minutes });
    const dropEmails = await sendDropNotifications(store, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
    return NextResponse.json({ ...reconciled, holdsReleased, dropEmails });
  } catch (e) { return fail(e); }
}
