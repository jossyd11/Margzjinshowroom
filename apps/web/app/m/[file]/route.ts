import { promises as fs } from "node:fs";
import path from "node:path";
import { modelsDir } from "@/lib/uploads";

/** Serves admin-uploaded GLB files with an immutable cache (file names are random and never reused). */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[a-f0-9-]{8}\.glb$/.test(file)) return new Response("Not found", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(modelsDir(), file));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "model/gltf-binary", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
