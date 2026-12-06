"use client";
import { useEffect, useState } from "react";
import { fmtCountdown, type DropSnap } from "./useDrop";
import { track } from "@/lib/analytics";

export function DropBanner({ dropId, phase, msLeft, snap }: { dropId: string; phase: DropSnap["phase"]; msLeft: number; snap: DropSnap }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle"); const [msg, setMsg] = useState("");
  useEffect(() => { track("drop_page_view", { drop_id: dropId }); }, [dropId]);
  const pct = Math.round((snap.unitsLeft / Math.max(1, snap.totalUnits)) * 100);
  async function notify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setState("busy"); const f = new FormData(e.currentTarget);
    const r = await fetch(`/api/drops/${dropId}/notify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: f.get("email"), consent: f.get("consent") === "on" }) });
    const j = await r.json().catch(() => ({})); setState(r.ok ? "ok" : "err"); setMsg(r.ok ? "We'll email you the moment it opens." : j.error ?? "Could not save");
  }
  return (
    <div className="space-y-3 border-2 border-ink bg-white p-4" aria-live="polite">
      <p className="text-xs font-bold uppercase tracking-widest text-accent">Limited drop</p>
      {phase === "upcoming" && <><p className="text-sm">Opens in</p><p className="font-display text-3xl tabular-nums" role="timer">{fmtCountdown(msLeft)}</p>
        {state === "ok" ? <p role="status" className="text-sm font-medium">{msg}</p> : (
          <form onSubmit={notify} className="space-y-2"><div className="flex gap-2"><label className="sr-only" htmlFor="dn">Email</label><input id="dn" name="email" type="email" required placeholder="Email me when it opens" className="input" /><button className="btn" disabled={state === "busy"}>Notify me</button></div>
            <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" required className="mt-0.5" /> I agree to get one email when this drop opens.</label>{state === "err" && <p role="alert" className="text-sm text-accent">{msg}</p>}</form>)}</>}
      {phase === "live" && <><p className="text-sm">Ends in</p><p className="font-display text-3xl tabular-nums" role="timer">{fmtCountdown(msLeft)}</p>
        <div className="h-2 bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Units remaining"><div className="h-2 bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
        <p className="text-sm"><b>{snap.unitsLeft}</b> of {snap.totalUnits} left · limit {snap.maxPerCustomer} per customer. Items are held for a few minutes while you pay.</p></>}
      {phase === "sold_out" && <p className="font-semibold">Sold out. Follow us for the next drop.</p>}
      {phase === "ended" && <p className="font-semibold">This drop has ended.</p>}
    </div>
  );
}
