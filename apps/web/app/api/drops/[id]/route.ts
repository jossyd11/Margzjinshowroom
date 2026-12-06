import { NextResponse } from "next/server";
import { dropState, rateLimit } from "@margzjin/core";
import { getStore, clientIp } from "@/lib/server";

/** Public, cache-free snapshot with the SERVER clock. Clients derive their clock offset from `now`. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!rateLimit(`drop:${clientIp(req)}`, 120, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const d = await (await getStore()).getDrop((await params).id);
  if (!d) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(dropState(d), { headers: { "Cache-Control": "no-store" } });
}
