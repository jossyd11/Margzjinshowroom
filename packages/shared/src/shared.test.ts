import { describe, it, expect } from "vitest";
import { activePrice, discountPercent, isSaleActive, formatNaira, koboToNairaString, percentOf, canTransition, assertTransition, CreateOrderInputSchema, NG_PHONE, lowestPrice } from "./index";

const v = { price: 2500000, salePrice: 2000000, saleStartsAt: "2026-12-01T00:00:00Z", saleEndsAt: "2026-12-31T00:00:00Z" };
describe("pricing", () => {
  it("uses sale price only inside the window", () => {
    expect(activePrice(v, new Date("2026-12-10"))).toBe(2000000);
    expect(activePrice(v, new Date("2026-11-30"))).toBe(2500000);
    expect(activePrice(v, new Date("2027-01-01"))).toBe(2500000);
  });
  it("derives discount percent", () => {
    expect(discountPercent(v, new Date("2026-12-10"))).toBe(20);
    expect(discountPercent({ price: 300, salePrice: 200 }, new Date())).toBe(33);
    expect(discountPercent(v, new Date("2027-02-01"))).toBe(0);
  });
  it("ignores a sale price that is not lower", () => {
    expect(isSaleActive({ price: 100, salePrice: 100 })).toBe(false);
    expect(isSaleActive({ price: 100, salePrice: 150 })).toBe(false);
  });
  it("finds the lowest price", () => { expect(lowestPrice([{ price: 5 }, { price: 3 }])?.price).toBe(3); });
});
describe("money", () => {
  it("formats and converts with integers", () => {
    expect(formatNaira(2500000)).toBe("₦25,000");
    expect(formatNaira(2500050)).toBe("₦25,000.50");
    expect(koboToNairaString(2500050)).toBe("25000.50");
    expect(koboToNairaString(5)).toBe("0.05");
    expect(percentOf(1000000, 10)).toBe(100000);
    expect(() => formatNaira(1.5)).toThrow();
  });
});
describe("order state machine", () => {
  it("allows the happy path", () => {
    const path = ["pending", "paid", "processing", "shipped", "delivered"] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i]!, path[i + 1]!)).toBe(true);
  });
  it("rejects everything else", () => {
    expect(canTransition("pending", "shipped")).toBe(false);
    expect(canTransition("delivered", "processing")).toBe(false);
    expect(() => assertTransition("cancelled", "paid")).toThrow();
    expect(canTransition("refunded", "paid")).toBe(false);
  });
});
describe("input schema", () => {
  const base = { items: [{ productId: "a", sku: "s", qty: 1 }], email: "A@b.com", acceptTerms: true,
    address: { fullName: "Ada Obi", phone: "08031234567", line1: "12 Road", lga: "Ikeja", state: "Lagos" } };
  it("accepts valid input", () => expect(CreateOrderInputSchema.safeParse(base).success).toBe(true));
  it("rejects client totals/prices", () => {
    expect(CreateOrderInputSchema.safeParse({ ...base, total: 1 }).success).toBe(false);
    expect(CreateOrderInputSchema.safeParse({ ...base, items: [{ productId: "a", sku: "s", qty: 1, price: 1 }] }).success).toBe(false);
  });
  it("validates phone and state", () => {
    for (const p of ["08031234567", "+2348031234567", "2347031234567"]) expect(NG_PHONE.test(p)).toBe(true);
    for (const p of ["0603123456", "12345", "080312345678"]) expect(NG_PHONE.test(p)).toBe(false);
    expect(CreateOrderInputSchema.safeParse({ ...base, address: { ...base.address, state: "Narnia" } }).success).toBe(false);
  });
});

import { isInAppBrowser, isMobileBrowser } from "./index";
describe("in-app browser detection", () => {
  const ig = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 Instagram 330.0.0.12.109 (iPhone14,5)";
  const tt = "Mozilla/5.0 (Linux; Android 13; SM-A137F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview/d8a21c6";
  const fb = "Mozilla/5.0 (Linux; Android 12; TECNO KG5) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0.38.108;]";
  const chrome = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
  it("flags Instagram, TikTok and Facebook in-app browsers", () => { for (const u of [ig, tt, fb]) expect(isInAppBrowser(u)).toBe(true); });
  it("does not flag real browsers", () => { for (const u of [chrome, safari, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36", ""]) expect(isInAppBrowser(u)).toBe(false); });
  it("detects mobile for the redirect fallback", () => { expect(isMobileBrowser(chrome)).toBe(true); expect(isMobileBrowser("Mozilla/5.0 (Windows NT 10.0) Chrome/124")).toBe(false); });
});
