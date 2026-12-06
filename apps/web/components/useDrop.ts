"use client";
import { useEffect, useRef, useState } from "react";

export interface DropSnap { now: string; phase: "upcoming" | "live" | "ended" | "sold_out"; startAt: string; endAt: string; unitsLeft: number; totalUnits: number; maxPerCustomer: number }

/**
 * Live drop state. The phase and countdown use the SERVER clock (offset measured from the API's `now`),
 * so a wrong device clock cannot open or extend a drop. Units left come from Realtime Database when configured, else polling.
 */
export function useDrop(dropId: string, initial: DropSnap, enabled = true) {
  const [snap, setSnap] = useState(initial);
  const offset = useRef(Date.parse(initial.now) - Date.now());
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const poll = async () => { try { const r = await fetch(`/api/drops/${dropId}`, { cache: "no-store" }); if (!r.ok || !live) return; const j = (await r.json()) as DropSnap; offset.current = Date.parse(j.now) - Date.now(); setSnap(j); } catch { /* keep last */ } };
    const id = setInterval(poll, 5000); poll();
    let unsub: (() => void) | undefined;
    if (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL && process.env.NEXT_PUBLIC_FIREBASE_API_KEY) {
      (async () => {
        const { firebaseApp } = await import("@/lib/firebase-client"); const { getDatabase, ref, onValue } = await import("firebase/database");
        unsub = onValue(ref(getDatabase(firebaseApp()), `drops/${dropId}/unitsLeft`), (v) => { if (live && typeof v.val() === "number") setSnap((s) => ({ ...s, unitsLeft: v.val() })); });
      })().catch(() => undefined);
    }
    return () => { live = false; clearInterval(id); unsub?.(); };
  }, [dropId, enabled]);
  const now = Date.now() + offset.current; void tick;
  const phase = now < Date.parse(snap.startAt) ? "upcoming" : now >= Date.parse(snap.endAt) ? "ended" : snap.unitsLeft <= 0 ? "sold_out" : "live";
  const target = phase === "upcoming" ? Date.parse(snap.startAt) : Date.parse(snap.endAt);
  return { snap, phase: phase as DropSnap["phase"], msLeft: Math.max(0, target - now) };
}
export function fmtCountdown(ms: number) {
  const s = Math.floor(ms / 1000); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${p(h)}h ${p(m)}m ${p(x)}s` : `${p(h)}:${p(m)}:${p(x)}`;
}
