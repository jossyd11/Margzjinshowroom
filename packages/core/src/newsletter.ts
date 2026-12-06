import { createHmac, timingSafeEqual } from "node:crypto";
import type { Store } from "./store";
import { AppError } from "./errors";
import { sendEmail } from "./email";

const secret = () => process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16 ? process.env.SESSION_SECRET : "dev-only-secret-change-me";
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const unsubscribeToken = (email: string) => createHmac("sha256", secret()).update(`unsub:${email.toLowerCase()}`).digest("hex").slice(0, 32);
export const unsubscribeUrl = (email: string) => `${site()}/newsletter/unsubscribe?e=${encodeURIComponent(email.toLowerCase())}&t=${unsubscribeToken(email)}`;
export function verifyUnsubscribe(email: string, token: string) {
  const good = unsubscribeToken(email); return token.length === good.length && timingSafeEqual(Buffer.from(token), Buffer.from(good));
}

/** Push a contact to Brevo. No-op without BREVO_API_KEY. Failures never block the signup. */
export async function syncToBrevo(email: string, subscribed: boolean, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const key = process.env.BREVO_API_KEY; if (!key) return false;
  try {
    const headers = { "api-key": key, "Content-Type": "application/json", accept: "application/json" };
    const r = subscribed
      ? await fetchImpl("https://api.brevo.com/v3/contacts", { method: "POST", headers, body: JSON.stringify({ email, updateEnabled: true, emailBlacklisted: false, ...(process.env.BREVO_NEWSLETTER_LIST_ID ? { listIds: [Number(process.env.BREVO_NEWSLETTER_LIST_ID)] } : {}) }) })
      : await fetchImpl(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, { method: "PUT", headers, body: JSON.stringify({ emailBlacklisted: true }) });
    if (!r.ok) console.error(`[brevo] ${r.status}`);
    return r.ok;
  } catch (e) { console.error("[brevo]", (e as Error).message); return false; }
}

/** Explicit-consent signup. The caller must have collected the consent tick. */
export async function subscribeNewsletter(store: Store, email: string, source: string) {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 200) throw new AppError("invalid_input", "Enter a valid email address");
  const r = await store.addSubscriber({ email: e, consent: true, source, createdAt: new Date().toISOString() });
  if (r.created) await sendEmail({ to: e, subject: "Welcome to MARGZJIN", html: `<p>You're on the list. We'll tell you about new colors and drops.</p><p style="font-size:12px"><a href="${unsubscribeUrl(e)}">Unsubscribe</a></p>` });
  await syncToBrevo(e, true);
  return r;
}
export async function unsubscribeNewsletter(store: Store, email: string, token: string) {
  if (!verifyUnsubscribe(email, token)) throw new AppError("invalid_token", "This unsubscribe link is not valid", 400);
  await store.unsubscribe(email); await syncToBrevo(email.toLowerCase(), false); return true;
}
