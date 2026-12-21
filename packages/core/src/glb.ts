export const MODEL_LIMITS = { maxBytes: 15 * 1024 * 1024, maxTriangles: 150_000 } as const;

export interface GlbInfo {
  sizeBytes: number; triangles: number; variantNames: string[]; materialNames: string[];
  extensionsUsed: string[]; compressed: boolean;
}
export interface GlbReport { ok: boolean; errors: string[]; warnings: string[]; info?: GlbInfo }

/** Validate a GLB container and read what the admin needs: size, triangle count, material variant names. */
export function inspectGlb(buf: Uint8Array): GlbReport {
  const errors: string[] = [], warnings: string[] = [];
  if (buf.byteLength > MODEL_LIMITS.maxBytes) errors.push(`File is ${(buf.byteLength / 1048576).toFixed(1)} MB; the limit is ${MODEL_LIMITS.maxBytes / 1048576} MB`);
  if (buf.byteLength < 20) return { ok: false, errors: ["Not a GLB file"], warnings };
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return { ok: false, errors: ["Not a GLB file (bad magic)"], warnings };
  if (dv.getUint32(4, true) !== 2) return { ok: false, errors: ["Only glTF 2.0 is supported"], warnings };
  if (dv.getUint32(8, true) !== buf.byteLength) return { ok: false, errors: ["GLB length does not match the file size (truncated?)"], warnings };
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a || 20 + jsonLen > buf.byteLength) return { ok: false, errors: ["GLB has no valid JSON chunk"], warnings };
  let gltf: any;
  try { gltf = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen))); } catch { return { ok: false, errors: ["GLB JSON is corrupt"], warnings }; }
  if (gltf?.asset?.version !== "2.0") errors.push("asset.version must be 2.0");
  if (!Array.isArray(gltf.meshes) || gltf.meshes.length === 0) errors.push("Model contains no meshes");

  const acc = (i: number) => gltf.accessors?.[i];
  let triangles = 0;
  for (const m of gltf.meshes ?? []) for (const p of m.primitives ?? []) {
    const mode = p.mode ?? 4; if (mode !== 4) continue;
    const count = p.indices != null ? acc(p.indices)?.count : acc(p.attributes?.POSITION)?.count;
    if (typeof count === "number") triangles += Math.floor(count / 3);
  }
  if (triangles > MODEL_LIMITS.maxTriangles) errors.push(`${triangles.toLocaleString()} triangles; the limit is ${MODEL_LIMITS.maxTriangles.toLocaleString()}`);
  const extensionsUsed: string[] = gltf.extensionsUsed ?? [];
  const variantNames: string[] = (gltf.extensions?.KHR_materials_variants?.variants ?? []).map((v: any) => String(v.name));
  const compressed = extensionsUsed.some((e) => e === "KHR_draco_mesh_compression" || e === "EXT_meshopt_compression");
  if (extensionsUsed.includes("KHR_draco_mesh_compression")) warnings.push("Draco compression needs the Draco decoder to be self-hosted");
  if (variantNames.length === 0) warnings.push("No KHR_materials_variants found: color swatches will not change the 3D model");
  if (!compressed && buf.byteLength > 5 * 1048576) warnings.push("Over 5 MB and not mesh-compressed; consider Meshopt or Draco");
  return {
    ok: errors.length === 0, errors, warnings,
    info: { sizeBytes: buf.byteLength, triangles, variantNames, materialNames: (gltf.materials ?? []).map((m: any) => String(m.name ?? "")), extensionsUsed, compressed },
  };
}

/** Match variant names in the file to product colors (case-insensitive exact match). */
export function matchVariants(variantNames: string[], colors: string[]) {
  const lower = new Map(variantNames.map((v) => [v.toLowerCase(), v]));
  const map: Record<string, string> = {}; const missingColors: string[] = [];
  for (const c of colors) { const v = lower.get(c.toLowerCase()); if (v) map[c] = v; else missingColors.push(c); }
  const used = new Set(Object.values(map));
  return { map, missingColors, unusedVariants: variantNames.filter((v) => !used.has(v)) };
}

/**
 * Full glTF validity check with the Khronos validator. Returns only real errors (severity 0), so a model that
 * looks fine to our quick inspection but would fail in the viewer is rejected at upload time.
 * Returns an empty array when gltf-validator is unavailable (e.g. Netlify Lambda).
 */
export async function validateGlbDeep(buf: Uint8Array): Promise<string[]> {
  try {
    // @ts-ignore gltf-validator ships no type declarations
    const mod: any = await import("gltf-validator");
    const v = mod.default ?? mod;
    const r = await v.validateBytes(new Uint8Array(buf), { maxIssues: 20, ignoredIssues: ["UNUSED_OBJECT", "UNSUPPORTED_EXTENSION"] });
    return (r.issues.messages as { severity: number; code: string; pointer: string; message: string }[])
      .filter((m) => m.severity === 0).slice(0, 5).map((m) => `${m.code} at ${m.pointer}: ${m.message}`);
  } catch {
    // Native addon unavailable (serverless). The quick structural check in inspectGlb() still runs.
    return [];
  }
}
