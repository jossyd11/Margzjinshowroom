import { NextResponse } from "next/server";
import { rateLimit } from "@margzjin/core";
import { getStore, clientIp } from "@/lib/server";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!rateLimit(`notify:${clientIp(req)}`, 5, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const { email, consent } = await req.json().catch(() => ({}));
  const e = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 200) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  if (consent !== true) return NextResponse.json({ error: "Please tick the consent box" }, { status: 400 });
  const store = await getStore(); const id = (await params).id;
  if (!(await store.getDrop(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await store.addDropNotify(id, e);
  return NextResponse.json({ ok: true });
}
