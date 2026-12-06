"use client";
import { useEffect, useRef, useState } from "react";

/** Admin preview: switch color variants, then capture the current view as the model's poster. */
export function PosterTool({ productId, modelId, src, orbit, colors, variantMap }: { productId: string; modelId: string; src: string; orbit: string; colors: string[]; variantMap: Record<string, string> }) {
  const ref = useRef<any>(null); const [ready, setReady] = useState(false); const [msg, setMsg] = useState(""); const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (customElements.get("model-viewer")) { setReady(true); return; }
    const s = document.createElement("script"); s.type = "module"; s.src = "/vendor/model-viewer.min.js"; document.head.appendChild(s);
    customElements.whenDefined("model-viewer").then(() => setReady(true));
  }, []);
  useEffect(() => { const m = ref.current; if (!m) return; const on = () => setLoaded(true); m.addEventListener("load", on); if (m.loaded) setLoaded(true); return () => m.removeEventListener("load", on); }, [ready]);
  async function capture() {
    setMsg("Capturing...");
    try {
      const blob: Blob = await ref.current.toBlob({ mimeType: "image/png", idealAspect: true });
      const f = new FormData(); f.set("productId", productId); f.set("modelId", modelId); f.set("file", new File([blob], "poster.png", { type: "image/png" }));
      const r = await fetch("/api/admin/poster", { method: "POST", body: f }); const j = await r.json();
      setMsg(r.ok ? "Poster saved." : j.error ?? "Failed");
    } catch (e) { setMsg(`Capture failed: ${(e as Error).message}`); }
  }
  return (
    <div className="space-y-2">
      <div className="aspect-square max-w-md bg-paper">{ready ? <model-viewer ref={ref} src={src} loading="eager" camera-controls="" camera-orbit={orbit} shadow-intensity="0.6" style={{ width: "100%", height: "100%" }} alt="Preview" /> : <p className="p-4 text-sm text-muted">Loading viewer...</p>}</div>
      <div className="flex flex-wrap gap-2">{colors.map((c) => <button key={c} type="button" className="btn btn-outline" disabled={!variantMap[c]} onClick={() => { if (ref.current) ref.current.variantName = variantMap[c]; }}>{c}</button>)}
        <button type="button" className="btn" onClick={capture} disabled={!loaded}>Capture poster</button></div>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}
