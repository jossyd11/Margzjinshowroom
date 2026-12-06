import { describe, it, expect } from "vitest";
import { createFirebaseSession, verifyFirebaseSession, grantAdminClaim } from "./firebase-auth";

const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const signUp = async (email: string) => {
  const r = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "password123", returnSecureToken: true }) });
  return (await r.json()) as { idToken: string; localId: string };
};
const signIn = async (email: string) => {
  const r = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "password123", returnSecureToken: true }) });
  return (await r.json()) as { idToken: string };
};
describe.skipIf(!host)("firebase auth (emulator)", () => {
  it("turns an ID token into a verifiable session cookie; admin only via custom claim", async () => {
    const u = await signUp("shopper@example.com");
    const { cookie, claims } = await createFirebaseSession(u.idToken);
    expect(claims).toMatchObject({ uid: u.localId, email: "shopper@example.com", admin: false });
    expect((await verifyFirebaseSession(cookie))?.uid).toBe(u.localId);
    expect(await verifyFirebaseSession("garbage")).toBeUndefined();
    await grantAdminClaim("shopper@example.com");
    const again = await createFirebaseSession((await signIn("shopper@example.com")).idToken);
    expect(again.claims.admin).toBe(true);
    expect((await verifyFirebaseSession(again.cookie))?.admin).toBe(true);
  });
});
