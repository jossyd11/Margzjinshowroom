import { NextResponse } from "next/server";
import { rateLimit } from "@margzjin/core";
import { AUTH_MODE, startFirebaseSession } from "@/lib/auth";
import { clientIp, fail } from "@/lib/server";
import { getStore } from "@/lib/server";
import { ensureProfile } from "@margzjin/core";

/** Firebase mode: the browser signs in with the Firebase SDK, then trades a fresh ID token for an httpOnly session cookie. */
export async function POST(req: Request) {
  try {
    if (AUTH_MODE !== "firebase") return NextResponse.json({ error: "Not available" }, { status: 404 });
    if (!rateLimit(`session:${clientIp(req)}`, 20, 60_000)) return NextResponse.json({ error: "Too many attempts" }, { status: 429 });
    const { idToken } = await req.json();
    if (typeof idToken !== "string" || idToken.length < 20) return NextResponse.json({ error: "Bad token" }, { status: 400 });
    const { createFirebaseSession } = await import("@margzjin/core/src/firebase-auth");
    const { cookie, claims } = await createFirebaseSession(idToken);
    await ensureProfile(await getStore(), claims);
    await startFirebaseSession(cookie);
    return NextResponse.json({ ok: true, admin: claims.admin });
  } catch (e) { console.error("[auth]", (e as Error).message); return NextResponse.json({ error: "Could not sign you in" }, { status: 401 }); }
}
void fail;
