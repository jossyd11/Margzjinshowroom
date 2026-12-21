"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppError, signUpLocal, loginLocal, updateProfile, saveAddressFor, deleteAccount, rateLimit } from "@margzjin/core";
import { getStore } from "@/lib/server";
import { AUTH_MODE, startLocalSession, endSession, requireUser } from "@/lib/auth";
import { headers } from "next/headers";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function go(p: string, msg?: string, kind: "ok" | "err" = "err"): never { redirect(msg ? `${p}${p.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}` : p); }
const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") ? n : "/account");
async function ip() { return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"; }
async function guard<T>(p: string, fn: () => Promise<T>): Promise<T> { try { return await fn(); } catch (e) { if (e instanceof AppError) go(p, e.message); throw e; } }

export async function login(f: FormData) {
  const next = safeNext(s(f, "next")); const back = `/account/login?next=${encodeURIComponent(next)}`;
  if (AUTH_MODE !== "local") go(back, "Use the sign-in form");
  if (!rateLimit(`login:${await ip()}`, 10, 60_000)) go(back, "Too many attempts. Wait a minute.");
  const u = await guard(back, async () => loginLocal(await getStore(), s(f, "email"), String(f.get("password") ?? "")));
  await startLocalSession(u.uid); redirect(u.admin && next === "/account" ? "/admin" : next);
}
export async function signup(f: FormData) {
  const next = safeNext(s(f, "next")); const back = `/account/signup?next=${encodeURIComponent(next)}`;
  if (AUTH_MODE !== "local") go(back, "Use the sign-up form");
  if (!rateLimit(`signup:${await ip()}`, 5, 60_000)) go(back, "Too many attempts. Wait a minute.");
  const u = await guard(back, async () => signUpLocal(await getStore(), { email: s(f, "email"), password: String(f.get("password") ?? ""), name: s(f, "name") }));
  await startLocalSession(u.uid); redirect(u.admin ? "/admin" : next);
}
export async function logout() { await endSession(); redirect("/"); }

export async function saveProfile(f: FormData) {
  const me = await requireUser();
  await guard("/account", async () => updateProfile(await getStore(), me.uid, { name: s(f, "name"), phone: s(f, "phone") }));
  revalidatePath("/account"); go("/account", "Profile saved", "ok");
}
export async function addAddress(f: FormData) {
  const me = await requireUser();
  await guard("/account", async () => saveAddressFor(await getStore(), me.uid, { fullName: s(f, "fullName"), phone: s(f, "phone"), line1: s(f, "line1"), landmark: s(f, "landmark"), lga: s(f, "lga"), state: s(f, "state"), label: s(f, "label") }));
  go("/account", "Address saved", "ok");
}
export async function removeAddress(f: FormData) { const me = await requireUser(); await (await getStore()).deleteAddress(me.uid, s(f, "id")); go("/account", "Address removed", "ok"); }
export async function deleteMyAccount(f: FormData) {
  const me = await requireUser();
  if (s(f, "confirm").toLowerCase() !== "delete") go("/account", "Type DELETE to confirm");
  await deleteAccount(await getStore(), me.uid);
  if (AUTH_MODE === "firebase") { const { deleteFirebaseUser } = await import("@margzjin/core/src/firebase-auth"); await deleteFirebaseUser(me.uid).catch(() => undefined); }
  await endSession(); redirect("/?deleted=1");
}
