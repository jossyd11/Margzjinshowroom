import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export interface FirebaseClaims { uid: string; email: string; name?: string; emailVerified: boolean; admin: boolean }
function auth() {
  if (!getApps().length) initializeApp(process.env.FIREBASE_PROJECT_ID ? { projectId: process.env.FIREBASE_PROJECT_ID } : undefined);
  return getAuth();
}
const toClaims = (d: any): FirebaseClaims => ({ uid: d.uid, email: String(d.email ?? ""), name: d.name, emailVerified: !!d.email_verified, admin: d.admin === true });

/** Exchange a fresh ID token (from the client SDK) for a long-lived httpOnly session cookie value. */
export async function createFirebaseSession(idToken: string, days = 5): Promise<{ cookie: string; claims: FirebaseClaims }> {
  const a = auth(); const decoded = await a.verifyIdToken(idToken, true);
  if (Date.now() / 1000 - decoded.auth_time > 5 * 60) throw new Error("Recent sign-in required");
  const cookie = await a.createSessionCookie(idToken, { expiresIn: days * 86400_000 });
  return { cookie, claims: toClaims(decoded) };
}
export async function verifyFirebaseSession(cookie: string): Promise<FirebaseClaims | undefined> {
  try { return toClaims(await auth().verifySessionCookie(cookie, true)); } catch { return undefined; }
}
export async function deleteFirebaseUser(uid: string) { await auth().deleteUser(uid); }
/** Grant the admin custom claim to an existing user (used by scripts/grant-admin.mjs). */
export async function grantAdminClaim(email: string) {
  const a = auth(); const u = await a.getUserByEmail(email);
  await a.setCustomUserClaims(u.uid, { ...(u.customClaims ?? {}), admin: true }); return u.uid;
}
