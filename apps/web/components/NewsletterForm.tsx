"use client";
import { useState } from "react";
import { track } from "@/lib/analytics";
export function NewsletterForm({ source = "footer" }: { source?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setState("busy");
    const f = new FormData(e.currentTarget);
    const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: f.get("email"), consent: f.get("consent") === "on", source }) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) track("newsletter_signup", { source });
    setState(res.ok ? "ok" : "err"); setMsg(res.ok ? "You're on the list." : j.error ?? "Could not subscribe");
  }
  if (state === "ok") return <p role="status" className="font-medium">{msg}</p>;
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <label className="sr-only" htmlFor={`nl-${source}`}>Email</label>
        <input id={`nl-${source}`} name="email" type="email" required placeholder="you@example.com" className="input" autoComplete="email" />
        <button className="btn" disabled={state === "busy"}>Join</button>
      </div>
      <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" required className="mt-0.5" />
        I agree to receive MARGZJIN news and offers by email. I can unsubscribe at any time.</label>
      {state === "err" && <p role="alert" className="text-sm text-accent">{msg}</p>}
    </form>
  );
}
