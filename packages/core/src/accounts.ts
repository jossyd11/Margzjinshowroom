import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AddressSchema, type SavedAddress, type UserProfile } from "@margzjin/shared";
import type { Store } from "./store";
import { AppError } from "./errors";
import { hashPassword, checkPasswordHash } from "./session";

const Email = z.string().trim().toLowerCase().email().max(200);
const SignUp = z.object({ email: Email, password: z.string().min(8, "Use at least 8 characters").max(200), name: z.string().trim().min(2).max(100) });

/** Admin rule for the built-in (local) accounts. Firebase mode uses the `admin` custom claim instead. */
export function isBootstrapAdmin(email: string): boolean {
  const boot = process.env.ADMIN_BOOTSTRAP_EMAIL ?? (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_APP_ENV === "production" ? "" : "admin@margzjin.test");
  return !!boot && boot.trim().toLowerCase() === email.toLowerCase();
}

export async function signUpLocal(store: Store, raw: unknown): Promise<UserProfile> {
  const p = SignUp.safeParse(raw);
  if (!p.success) throw new AppError("invalid_input", p.error.issues.map((i) => i.message).join("; "));
  if (await store.getUserByEmail(p.data.email)) throw new AppError("email_taken", "An account with this email already exists. Log in instead.", 409);
  const u: UserProfile = {
    uid: randomUUID(), email: p.data.email, name: p.data.name, createdAt: new Date().toISOString(),
    passwordHash: hashPassword(p.data.password), ...(isBootstrapAdmin(p.data.email) ? { admin: true } : {}),
  };
  await store.saveUser(u);
  return u;
}
export async function loginLocal(store: Store, email: string, password: string): Promise<UserProfile> {
  const u = await store.getUserByEmail(String(email).trim().toLowerCase());
  const ok = checkPasswordHash(String(password), u?.passwordHash);
  if (!u || !ok) throw new AppError("bad_login", "Wrong email or password", 401);
  return u;
}
/** Create the profile on first Firebase sign-in; claim guest orders only when the email is verified. */
export async function ensureProfile(store: Store, c: { uid: string; email: string; name?: string; emailVerified: boolean }): Promise<UserProfile> {
  let u = await store.getUser(c.uid);
  if (!u) {
    u = { uid: c.uid, email: c.email.toLowerCase(), name: c.name?.trim() || c.email.split("@")[0]!, createdAt: new Date().toISOString() };
    await store.saveUser(u);
  }
  if (c.emailVerified) await store.claimOrders(c.email, c.uid);
  return u;
}
export async function updateProfile(store: Store, uid: string, raw: { name?: string; phone?: string }) {
  const u = await store.getUser(uid); if (!u) throw new AppError("not_found", "Account not found", 404);
  const name = raw.name?.trim(); const phone = raw.phone?.trim();
  if (name !== undefined && (name.length < 2 || name.length > 100)) throw new AppError("invalid_input", "Enter your name");
  if (phone && !/^(?:\+?234|0)[789][01]\d{8}$/.test(phone)) throw new AppError("invalid_input", "Enter a valid Nigerian phone number");
  await store.saveUser({ ...u, ...(name ? { name } : {}), ...(phone !== undefined ? { phone: phone || undefined } : {}) });
}
export async function saveAddressFor(store: Store, uid: string, raw: unknown, id?: string): Promise<SavedAddress> {
  const label = typeof (raw as any)?.label === "string" ? (raw as any).label.slice(0, 40) : undefined;
  const p = AddressSchema.safeParse(raw);
  if (!p.success) throw new AppError("invalid_input", p.error.issues.map((i) => i.message).join("; "));
  if ((await store.listAddresses(uid)).length >= 10 && !id) throw new AppError("invalid_input", "You can save up to 10 addresses");
  const a: SavedAddress = { ...p.data, id: id ?? randomUUID().slice(0, 8), ...(label ? { label } : {}) };
  await store.saveAddress(uid, a); return a;
}
/** NDPA: delete profile and saved addresses. Orders are kept (accounting/legal) but detached from the account. */
export async function deleteAccount(store: Store, uid: string) { await store.deleteUser(uid); }
