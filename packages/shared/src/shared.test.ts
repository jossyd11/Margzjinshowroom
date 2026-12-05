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
