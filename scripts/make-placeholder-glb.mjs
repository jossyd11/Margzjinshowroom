// Generates a SMALL PLACEHOLDER GLB (blocky trousers) with KHR_materials_variants for Olive / Grey / Camel.
// Replace with the real jogger-on-figure model before launch. Usage: node scripts/make-placeholder-glb.mjs
import { writeFileSync, mkdirSync } from "node:fs";
const box = (cx, cy, cz, sx, sy, sz) => {
  const P = [], N = [], I = [];
  const faces = [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,-1],[1,0,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]];
  for (const [n, u, v] of faces) {
    const b = P.length / 3;
    for (const [a, c] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      P.push(cx + (n[0]+u[0]*a+v[0]*c)*sx/2, cy + (n[1]+u[1]*a+v[1]*c)*sy/2, cz + (n[2]+u[2]*a+v[2]*c)*sz/2); N.push(...n);
    }
    I.push(b, b+1, b+2, b, b+2, b+3);
  }
  return { P, N, I };
};
const parts = [box(-0.17, 0.0, 0, 0.3, 0.9, 0.3), box(0.17, 0.0, 0, 0.3, 0.9, 0.3), box(0, 0.5, 0, 0.7, 0.18, 0.34)];
const P = [], N = [], I = [];
for (const p of parts) { const b = P.length / 3; P.push(...p.P); N.push(...p.N); I.push(...p.I.map((i) => i + b)); }
const pos = new Float32Array(P), nor = new Float32Array(N), idx = new Uint16Array(I);
const pad4 = (n) => (n + 3) & ~3;
const bin = Buffer.alloc(pad4(pos.byteLength) + pad4(nor.byteLength) + pad4(idx.byteLength));
Buffer.from(pos.buffer).copy(bin, 0); Buffer.from(nor.buffer).copy(bin, pad4(pos.byteLength)); Buffer.from(idx.buffer).copy(bin, pad4(pos.byteLength) + pad4(nor.byteLength));
const min = [0,1,2].map((k) => Math.min(...P.filter((_, i) => i % 3 === k))), max = [0,1,2].map((k) => Math.max(...P.filter((_, i) => i % 3 === k)));
const mat = (name, c) => ({ name, pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0, roughnessFactor: 0.95 } });
const hex = (h) => [1,3,5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const gltf = {
  asset: { version: "2.0", generator: "margzjin placeholder" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: "joggerPlaceholder" }],
  extensionsUsed: ["KHR_materials_variants"], extensions: { KHR_materials_variants: { variants: [{ name: "Olive" }, { name: "Grey" }, { name: "Camel" }] } },
  materials: [mat("Olive", hex("#6b7345")), mat("Grey", hex("#a5aaa5")), mat("Camel", hex("#9a6a2a"))],
  meshes: [{ name: "trousers", primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0,
    extensions: { KHR_materials_variants: { mappings: [{ material: 0, variants: [0] }, { material: 1, variants: [1] }, { material: 2, variants: [2] }] } } }] }],
  accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: "VEC3", min, max }, { bufferView: 1, componentType: 5126, count: nor.length / 3, type: "VEC3" }, { bufferView: 2, componentType: 5123, count: idx.length, type: "SCALAR" }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.byteLength, target: 34962 }, { buffer: 0, byteOffset: pad4(pos.byteLength), byteLength: nor.byteLength, target: 34962 }, { buffer: 0, byteOffset: pad4(pos.byteLength) + pad4(nor.byteLength), byteLength: idx.byteLength, target: 34963 }],
  buffers: [{ byteLength: bin.length }],
};
let json = Buffer.from(JSON.stringify(gltf)); json = Buffer.concat([json, Buffer.alloc(pad4(json.length) - json.length, 0x20)]);
const total = 12 + 8 + json.length + 8 + bin.length; const out = Buffer.alloc(total); let o = 0;
out.writeUInt32LE(0x46546c67, o); out.writeUInt32LE(2, o += 4); out.writeUInt32LE(total, o += 4);
out.writeUInt32LE(json.length, o += 4); out.writeUInt32LE(0x4e4f534a, o += 4); json.copy(out, o += 4); o += json.length;
out.writeUInt32LE(bin.length, o); out.writeUInt32LE(0x004e4942, o += 4); bin.copy(out, o += 4);
mkdirSync("apps/web/public/models", { recursive: true }); writeFileSync("apps/web/public/models/placeholder-jogger.glb", out);
console.log("wrote", total, "bytes,", idx.length / 3, "triangles");
