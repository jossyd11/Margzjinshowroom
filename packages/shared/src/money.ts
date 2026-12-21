/** All money is integer kobo. Never floats. */
export function assertKobo(n: number, label = "amount"): number {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${label} must be a non-negative integer (kobo), got ${n}`);
  return n;
}
export const nairaToKobo = (naira: number): number => {
  const k = Math.round(naira * 100);
  return assertKobo(k);
};
export function formatNaira(kobo: number): string {
  assertKobo(kobo);
  const naira = Math.floor(kobo / 100);
  const rem = kobo % 100;
  const s = naira.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `₦${s}${rem ? "." + String(rem).padStart(2, "0") : ""}`;
}
/** Decimal string in naira for gateways that take naira (e.g. "20000.50"). Integer math only. */
export function koboToNairaString(kobo: number): string {
  assertKobo(kobo);
  return `${Math.floor(kobo / 100)}.${String(kobo % 100).padStart(2, "0")}`;
}
/** percent of kobo, rounded half-up, integer math. */
export function percentOf(kobo: number, percent: number): number {
  return Math.floor((kobo * percent + 50) / 100);
}
