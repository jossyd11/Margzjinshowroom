import { createHash } from "node:crypto";

/**
 * ALL Remita signing lives here.
 * TODO(confirm-with-remita): every formula below follows the commonly used pattern described in the
 * blueprint (SHA-512, concatenated, no separators). Verify each against Remita's current docs and the
 * demo environment before going live. Tests use self-computed vectors, NOT Remita's published examples.
 */
export const sha512 = (s: string) => createHash("sha512").update(s, "utf8").digest("hex");

/** RRR generation token: sha512(merchantId + serviceTypeId + orderId + amount + apiKey). `amount` is naira, as sent. */
export function rrrGenerationHash(p: { merchantId: string; serviceTypeId: string; orderId: string; amount: string; apiKey: string }) {
  return sha512(p.merchantId + p.serviceTypeId + p.orderId + p.amount + p.apiKey);
}
/** Status check hash: sha512(rrr + apiKey + merchantId). */
export function statusHash(p: { rrr: string; apiKey: string; merchantId: string }) {
  return sha512(p.rrr + p.apiKey + p.merchantId);
}
/** Hosted checkout hash: sha512(merchantId + rrr + apiKey). */
export function checkoutHash(p: { merchantId: string; rrr: string; apiKey: string }) {
  return sha512(p.merchantId + p.rrr + p.apiKey);
}
export function initAuthHeader(merchantId: string, token: string) {
  return `remitaConsumerKey=${merchantId},remitaConsumerToken=${token}`;
}
/** Remita often answers with JSONP: `jsonp ({...})`. Strip the wrapper if present. */
export function parseMaybeJsonp(text: string): any {
  const m = text.trim().match(/^[\w$.]*\s*\(([\s\S]*)\)\s*;?$/);
  return JSON.parse(m ? (m[1] as string) : text);
}
