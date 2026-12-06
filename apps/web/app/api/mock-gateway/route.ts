import { NextResponse } from "next/server";
import { getMockProvider } from "@margzjin/core";

/** Dev/demo only: simulates the customer's outcome on the mock hosted payment page. */
export async function POST(req: Request) {
  if (process.env.PAYMENT_PROVIDER && process.env.PAYMENT_PROVIDER !== "mock") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { rrr, outcome } = await req.json();
  if (!/^\d+$/.test(String(rrr)) || !["successful", "failed"].includes(outcome)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await getMockProvider().setState(String(rrr), outcome);
  return NextResponse.json({ ok: true });
}
