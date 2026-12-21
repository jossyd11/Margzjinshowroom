import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signSession, verifySession, ensureProfile } from "@margzjin/core";
import type { UserProfile } from "@margzjin/shared";
import { getStore } from "./server";

export const AUTH_MODE = (process.env.AUTH_MODE ?? "local") as "local" | "firebase";
const COOKIE = "mz_session";
const DAYS = 5;

export interface Session { uid: string; email: string; name: string; admin: boolean }

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (16+ random characters)");
  return "dev-only-secret-change-me";
}
const opts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

/** Local accounts: signed uid cookie. */
export async function startLocalSession(uid: string) {
  (await cookies()).set(COOKIE, signSession(uid, secret(), DAYS * 86400_000), opts(DAYS * 86400));
}
/** Firebase: store the verified Firebase session cookie as-is. */
export async function startFirebaseSession(cookie: string) {
  (await cookies()).set(COOKIE, cookie, opts(DAYS * 86400));
}
export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const c = (await cookies()).get(COOKIE)?.value;
  if (!c) return null;
  const store = await getStore();
  if (AUTH_MODE === "firebase") {
    const { verifyFirebaseSession } = await import("@margzjin/core/src/firebase-auth");
    const claims = await verifyFirebaseSession(c);
    if (!claims) return null;
    const u: UserProfile = await ensureProfile(store, claims);
    return { uid: u.uid, email: u.email, name: u.name, admin: claims.admin };
  }
  const uid = verifySession(c, secret());
  if (!uid) return null;
  const u = await store.getUser(uid);
  if (!u) return null;
  return { uid: u.uid, email: u.email, name: u.name, admin: u.admin === true };
}
export async function requireUser(next = "/account"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect(`/account/login?next=${encodeURIComponent(next)}`);
  return s;
}
/** Every admin page and action calls this. Returns the actor's email for the audit log. */
export async function requireAdmin(): Promise<string> {
  const s = await getSession();
  if (!s) redirect("/account/login?next=/admin");
  if (!s.admin) redirect("/account?denied=admin");
  return s.email;
}
export async function isAdmin() {
  return (await getSession())?.admin === true;
}
