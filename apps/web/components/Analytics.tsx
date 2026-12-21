"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

const GA = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID, META = process.env.NEXT_PUBLIC_META_PIXEL_ID, TT = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID;
function addScript(src: string, onload?: () => void) { const s = document.createElement("script"); s.async = true; s.src = src; if (onload) s.onload = onload; document.head.appendChild(s); }

function load() {
  const w = window as any;
  if (GA && !w.gtag) { w.dataLayer = w.dataLayer || []; w.gtag = function () { w.dataLayer.push(arguments); }; addScript(`https://www.googletagmanager.com/gtag/js?id=${GA}`); w.gtag("js", new Date()); w.gtag("config", GA, { anonymize_ip: true }); }
  if (META && !w.fbq) { const f: any = (w.fbq = function (...a: unknown[]) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); }); f.push = f; f.loaded = true; f.version = "2.0"; f.queue = []; addScript("https://connect.facebook.net/en_US/fbevents.js"); w.fbq("init", META); w.fbq("track", "PageView"); }
  if (TT && !w.ttq) { const t: any = (w.ttq = []); t._i = {}; t.methods = ["page", "track", "identify"]; t.methods.forEach((m: string) => (t[m] = (...a: unknown[]) => t.push([m, ...a]))); addScript(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${TT}&lib=ttq`); t.page(); }
}
/** Cookie notice. Pixels and GA4 load ONLY after the visitor accepts. */
export function Analytics() {
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  const hasTrackers = !!(GA || META || TT);
  useEffect(() => { const c = localStorage.getItem("mz-consent"); setChoice(c); if (c === "granted") load(); }, []);
  if (!hasTrackers || choice !== null) return null;
  const set = (v: "granted" | "denied") => { localStorage.setItem("mz-consent", v); setChoice(v); if (v === "granted") load(); };
  return (
    <div role="dialog" aria-label="Cookie notice" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white p-4 text-sm shadow-lg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl">We use cookies to measure visits and show relevant ads. Read our <Link className="underline" href="/policies/privacy">privacy policy</Link>.</p>
        <div className="flex gap-2"><button className="btn btn-outline" onClick={() => set("denied")}>Decline</button><button className="btn" onClick={() => set("granted")}>Accept</button></div>
      </div>
    </div>
  );
}
