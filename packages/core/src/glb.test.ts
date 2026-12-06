import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { inspectGlb, matchVariants, MODEL_LIMITS, validateGlbDeep } from "./glb";

const glb = () => new Uint8Array(readFileSync(new URL("../../../apps/web/public/models/placeholder-jogger.glb", import.meta.url)));
describe("glb validation", () => {
  it("passes the official Khronos validator, and a broken mapping is caught", async () => {
    expect(await validateGlbDeep(glb())).toEqual([]);
    const g = glb(); const bad = g.slice(); const find = new TextEncoder().encode('"material":0,"variants"'); const put = new TextEncoder().encode('"materiax":0,"variants"');
    const at = bad.findIndex((_, i) => find.every((c, k) => bad[i + k] === c)); expect(at).toBeGreaterThan(0); bad.set(put, at); // same length, invalid glTF
    expect(bad.length).toBe(g.length);
    expect((await validateGlbDeep(bad)).length).toBeGreaterThan(0);
  });
  it("reads size, triangles and material variant names", () => {
    const r = inspectGlb(glb());
    expect(r.ok).toBe(true); expect(r.info?.variantNames).toEqual(["Olive", "Grey", "Camel"]); expect(r.info?.triangles).toBe(36);
  });
  it("rejects non-GLB, truncated and oversized files", () => {
    expect(inspectGlb(new TextEncoder().encode("<html>not a model at all</html>")).ok).toBe(false);
    const g = glb(); expect(inspectGlb(g.slice(0, g.length - 10)).errors[0]).toMatch(/length/);
    const big = new Uint8Array(MODEL_LIMITS.maxBytes + 1); big.set(g.slice(0, 20));
    expect(inspectGlb(big).ok).toBe(false);
  });
  it("matches variants to product colors and reports mismatches", () => {
    const m = matchVariants(["Olive", "grey", "Navy"], ["Olive", "Grey", "Camel"]);
    expect(m.map).toEqual({ Olive: "Olive", Grey: "grey" }); expect(m.missingColors).toEqual(["Camel"]); expect(m.unusedVariants).toEqual(["Navy"]);
  });
});
