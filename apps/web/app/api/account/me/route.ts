import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getStore } from "@/lib/server";

/** Used by checkout to prefill email and saved addresses for logged-in customers. */
export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ user: null, addresses: [] });
  const store = await getStore(); const u = await store.getUser(s.uid);
  return NextResponse.json({ user: { email: s.email, name: s.name, phone: u?.phone }, addresses: await store.listAddresses(s.uid) });
}
