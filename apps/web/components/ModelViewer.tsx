"use client";
import { useEffect, useRef, useState } from "react";
import type { Model3D } from "@margzjin/shared";
import { track } from "@/lib/analytics";

declare module "react" { namespace JSX { interface IntrinsicElements { "model-viewer": any } } }

let scriptPromise: Promise<void> | undefined;
/** Self-hosted viewer, fetched only after a tap. */
function loadViewer(): Promise<void> {
  if (customElements.get("model-viewer")) return Promise.resolve();
  scriptPromise ??= new Promise<void>((res, rej) => {
    const s = document.createElement("script"); s.type = "module"; s.src = "/vendor/model-viewer.min.js"; s.onerror = () => rej(new Error("script")); document.head.appendChild(s);
    Promise.race([customElements.whenDefined("model-viewer"), new Promise((_, r) => setTimeout(() => r(new Error("timeout")), 20000))]).then(() => res(), rej);
  });
  return scriptPromise;
}
export function can3D(): { ok: boolean; reason?: string } {
  if (typeof window === "undefined") return { ok: false };
  const c = (navigator as any).connection;
  if (c?.saveData) return { ok: false, reason: "data_saver" };
  if (c && /(^|-)2g$/.test(c.effectiveType ?? "")) return { ok: false, reason: "slow_connection" };
  try { const cv = document.createElement("canvas"); if (!(cv.getContext("webgl2") || cv.getContext("webgl"))) return { ok: false, reason: "no_webgl" }; } catch { return { ok: false, reason: "no_webgl" }; }
  return { ok: true };
}

/** Poster first, model on tap. Any failure reports `onFail` so the page falls back to the photo gallery. */
export function ModelViewer({ model, color, productId, posterUrl, name, onFail }: { model: Model3D; color: string; productId: string; posterUrl: string; name: string; onFail: (reason: string) => void }) {
  const [ready, setReady] = useState(false);
  const el = useRef<any>(null);
  const variant = model.variantMap[color];
  useEffect(() => { let live = true; loadViewer().then(() => live && setReady(true)).catch((e) => { track("3d_load_error", { product_id: productId, reason: String(e?.message ?? e) }); onFail("load"); }); return () => { live = false; }; /* eslint-disable-next-line */ }, []);
  useEffect(() => { track("view_3d", { product_id: productId, model_id: model.id }); }, [productId, model.id]);
  useEffect(() => { if (variant) track("variant_view", { product_id: productId, color, variant }); }, [variant, color, productId]);
  useEffect(() => {
    const m = el.current; if (!m) return;
    const err = () => { track("3d_load_error", { product_id: productId, reason: "model_error" }); onFail("error"); };
    const ar = (e: any) => { if (e.detail?.status === "session-started") track("ar_launch", { product_id: productId }); };
    m.addEventListener("error", err); m.addEventListener("ar-status", ar);
    return () => { m.removeEventListener("error", err); m.removeEventListener("ar-status", ar); };
  }, [ready, productId, onFail]);
  if (!ready) return <div className="relative flex aspect-square w-full items-center justify-center bg-white text-sm text-muted" role="status">Loading 3D model...</div>;
  return (
    <div className="relative aspect-square w-full bg-white">
      <model-viewer ref={el} loading="eager" src={`/${model.glbPath}`} {...(model.usdzPath ? { "ios-src": `/${model.usdzPath}` } : {})} poster={posterUrl} alt={`3D model of ${name}`}
        camera-controls="" touch-action="pan-y" {...(model.autoRotate ? { "auto-rotate": "" } : {})} camera-orbit={model.cameraOrbit} shadow-intensity="0.6" ar="" ar-modes="webxr scene-viewer quick-look"
        {...(variant ? { "variant-name": variant } : {})} style={{ width: "100%", height: "100%" }} reveal="auto">
        {model.hotspots.map((h, i) => (<button key={i} slot={`hotspot-${i}`} data-position={h.position} {...(h.normal ? { "data-normal": h.normal } : {})} className="rounded-full bg-ink px-2 py-1 text-xs text-white">{h.label}</button>))}
      </model-viewer>
      {model.placeholder && <p className="absolute left-2 top-2 bg-accent px-2 py-1 text-xs font-bold text-white">PLACEHOLDER MODEL</p>}
    </div>
  );
}
