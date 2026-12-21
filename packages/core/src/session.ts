import { createHmac, timingSafeEqual, scryptSync, randomBytes } from "node:crypto";

/** Signed session token: `uid.expMs.sig`. */
export function signSession(uid: string, secret: string, ttlMs: number, now = Date.now()): string {
  const v = `${uid}.${now + ttlMs}`;
  return `${v}.${createHmac("sha256", secret).update(v).digest("hex")}`;
}
export function verifySession(token: string | undefined, secret: string, now = Date.now()): string | undefined {
  if (!token) return undefined;
  const i = token.lastIndexOf("."); if (i < 0) return undefined;
  const v = token.slice(0, i), sig = token.slice(i + 1);
  const good = createHmac("sha256", secret).update(v).digest("hex");
  if (sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return undefined;
  const j = v.lastIndexOf("."); const exp = Number(v.slice(j + 1));
  return exp > now ? v.slice(0, j) : undefined;
}
export function hashPassword(pw: string): string {
  const salt = randomBytes(16); const h = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${h.toString("hex")}`;
}
export function checkPasswordHash(pw: string, stored: string | undefined): boolean {
  const [alg, saltHex, hashHex] = (stored ?? "").split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) { scryptSync(pw, "dummy-salt-dummy", 64); return false; } // keep timing similar
  const h = scryptSync(pw, Buffer.from(saltHex, "hex"), 64); const e = Buffer.from(hashHex, "hex");
  return h.length === e.length && timingSafeEqual(h, e);
}
