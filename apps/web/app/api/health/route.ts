import { NextResponse } from "next/server";
import { getStore } from "@/lib/server";

/** For uptime monitors. Checks that the data store answers. */
export async function GET() {
  try { await (await getStore()).getFlags(); return NextResponse.json({ ok: true, env: process.env.NEXT_PUBLIC_APP_ENV ?? "development" }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return NextResponse.json({ ok: false }, { status: 503 }); }
}
