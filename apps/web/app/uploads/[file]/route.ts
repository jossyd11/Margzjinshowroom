import { promises as fs } from "node:fs";
import path from "node:path";

/** Serves admin-uploaded product images (local/VPS mode). In production on Firebase, use Storage + CDN instead. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[a-f0-9-]{8}\.jpg$/.test(file)) return new Response("Not found", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "uploads", file));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
