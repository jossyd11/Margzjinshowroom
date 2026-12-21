import { NextResponse } from "next/server";
import { saveProductAdmin } from "@margzjin/core";
import { isAdmin, getSession } from "@/lib/auth";
import { getStore } from "@/lib/server";
import { processUpload } from "@/lib/uploads";

/** Admin-only: receives a PNG captured from the preview viewer and stores it as the model's poster. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const f = await req.formData(); const pid = String(f.get("productId")), mid = String(f.get("modelId")); const file = f.get("file") as File;
    const st = await getStore(); const p = await st.getProduct(pid); const m = p?.models.find((x) => x.id === mid);
    if (!p || !m) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const poster = await processUpload(file, `${p.name} 3D view poster`);
    await saveProductAdmin(st, (await getSession())!.email, { ...p, models: p.models.map((x) => (x.id === mid ? { ...x, poster } : x)) });
    return NextResponse.json({ ok: true, path: poster.path });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
}
