import Link from "next/link";
import { notFound } from "next/navigation";
import { matchVariants } from "@margzjin/core";
import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/auth";
import { uploadModel, saveModel, deleteModel } from "../../../actions";
import { Notice } from "../../../Notice";
import { PosterTool } from "./PosterTool";

export default async function ModelsAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin();
  const { id } = await params; const { ok, err } = await searchParams;
  const p = await (await getStore()).getProduct(id); if (!p) notFound();
  const colors = [...new Set(p.variants.map((v) => v.color))];
  return (
    <div className="space-y-8"><div><Link className="text-sm underline" href={`/admin/products/${p.id}`}>← {p.name}</Link><h1 className="font-display text-3xl">3D models</h1></div>
      <Notice ok={ok} err={err} />
      <form action={uploadModel} className="grid items-end gap-3 border border-line bg-white p-4 md:grid-cols-3"><input type="hidden" name="id" value={p.id} />
        <div className="md:col-span-2"><label className="label" htmlFor="glb">GLB file (up to 15 MB, 150k triangles; use KHR_materials_variants named exactly like each color)</label><input id="glb" name="glb" type="file" accept=".glb,model/gltf-binary" required className="input" /></div>
        <button className="btn">Validate and upload</button></form>
      {p.models.map((m) => { const match = matchVariants(m.variantNames, colors); return (
        <section key={m.id} className="space-y-4 border border-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Model {m.id}{m.placeholder ? " (placeholder)" : ""}</h2>
            <p className="text-sm text-muted">{(m.sizeBytes / 1048576).toFixed(2)} MB · {m.triangles.toLocaleString()} triangles · {m.poster ? "poster set" : "no poster"}</p></div>
          {match.missingColors.length > 0 && <p role="alert" className="border border-accent p-2 text-sm text-accent">No material variant for color: {match.missingColors.join(", ")}. Those swatches will not change the model.</p>}
          {match.unusedVariants.length > 0 && <p className="border border-line p-2 text-sm">Variants in the file with no matching color: {match.unusedVariants.join(", ")}</p>}
          <PosterTool productId={p.id} modelId={m.id} src={`/${m.glbPath}`} orbit={m.cameraOrbit} colors={colors} variantMap={m.variantMap} />
          <form action={saveModel} className="grid gap-3 md:grid-cols-3"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="modelId" value={m.id} />
            <div><label className="label" htmlFor={`co${m.id}`}>Starting camera (theta phi radius)</label><input id={`co${m.id}`} name="cameraOrbit" defaultValue={m.cameraOrbit} className="input" /></div>
            <label className="flex items-end gap-2 pb-3"><input type="checkbox" name="autoRotate" defaultChecked={m.autoRotate} /> Auto-rotate</label>
            <label className="flex items-end gap-2 pb-3"><input type="checkbox" name="placeholder" defaultChecked={m.placeholder} /> Mark as placeholder</label>
            <div><label className="label" htmlFor={`figureType${m.id}`}>Figure type</label><input id={`figureType${m.id}`} name="figureType" defaultValue={m.figure?.type ?? "mannequin"} className="input" /></div>
            <div><label className="label" htmlFor={`figureHeight${m.id}`}>Figure height (cm)</label><input id={`figureHeight${m.id}`} name="figureHeight" type="number" defaultValue={m.figure?.heightCm} className="input" /></div>
            <div><label className="label" htmlFor={`sizeWorn${m.id}`}>Size worn</label><input id={`sizeWorn${m.id}`} name="sizeWorn" defaultValue={m.sizeWorn} placeholder="M" className="input" /></div>
            <div><label className="label" htmlFor={`pose${m.id}`}>Pose name</label><input id={`pose${m.id}`} name="pose" defaultValue={m.figure?.poseName} className="input" /></div>
            <div className="md:col-span-3"><p className="label">Color to material variant</p><div className="grid gap-2 md:grid-cols-4">{colors.map((c) => <div key={c}><label className="text-xs">{c}</label><select name={`vm_${c}`} defaultValue={m.variantMap[c] ?? ""} className="input"><option value="">None</option>{m.variantNames.map((v) => <option key={v}>{v}</option>)}</select></div>)}</div></div>
            <div className="md:col-span-3"><label className="label" htmlFor={`hs${m.id}`}>Hotspots, one per line: label | x y z | nx ny nz (meters, from the viewer)</label>
              <textarea id={`hs${m.id}`} name="hotspots" rows={3} defaultValue={m.hotspots.map((h) => `${h.label} | ${h.position}${h.normal ? ` | ${h.normal}` : ""}`).join("\n")} className="input" placeholder="Drawcord | 0m 0.5m 0.18m | 0 0 1" /></div>
            <button className="btn md:w-40">Save model</button></form>
          <form action={deleteModel}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="modelId" value={m.id} /><button className="underline">Remove model</button></form>
        </section>); })}
    </div>
  );
}
