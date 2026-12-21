"use client";
/** Consent-gated event helper. GA4 names are used as-is; Meta and TikTok get their standard equivalents. */
type P = Record<string, unknown>;
const META: Record<string, string> = {
  view_item: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout",
  purchase: "Purchase", newsletter_signup: "Lead",
};
const TIKTOK: Record<string, string> = {
  view_item: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout",
  purchase: "CompletePayment", newsletter_signup: "SubmitForm",
};
export const consentGranted = () =>
  typeof localStorage !== "undefined" && localStorage.getItem("mz-consent") === "granted";

export function track(name: string, params: P = {}) {
  if (typeof window === "undefined") return;
  // Always recorded in memory so QA and tests can see what would be sent, even without consent or vendor IDs.
  const w0 = window as any;
  (w0.__mzEvents ??= []).push({ name, params });
  if (process.env.NEXT_PUBLIC_ANALYTICS_DEBUG) console.debug("[track]", name, params);
  if (!consentGranted()) return;
  const w = window as any;
  try {
    w.gtag?.("event", name, params);
    const value = typeof params.value === "number" ? { value: params.value, currency: "NGN" } : {};
    if (w.fbq) META[name] ? w.fbq("track", META[name], { ...params, ...value }) : w.fbq("trackCustom", name, params);
    if (w.ttq && TIKTOK[name]) w.ttq.track(TIKTOK[name], { ...params, ...value });
  } catch { /* analytics must never break the page */ }
}
/** Fire once per key (e.g. a purchase per order) even across reloads. */
export function trackOnce(key: string, name: string, params: P = {}) {
  if (typeof localStorage === "undefined") return;
  const k = `mz-once-${key}`;
  if (localStorage.getItem(k)) return;
  if (consentGranted()) localStorage.setItem(k, "1");
  track(name, params);
}
