"use client";
import { useState } from "react";
export function MockPayButtons({ rrr, orderId }: { rrr: string; orderId: string }) {
  const [busy, setBusy] = useState(false);
  async function go(outcome: "successful" | "failed") {
    setBusy(true);
    await fetch("/api/mock-gateway", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rrr, outcome }) });
    window.location.href = `/checkout/return?order=${orderId}&RRR=${rrr}`;
  }
  return <div className="flex gap-2"><button className="btn" disabled={busy} onClick={() => go("successful")}>Pay successfully</button><button className="btn btn-outline" disabled={busy} onClick={() => go("failed")}>Fail payment</button></div>;
}
