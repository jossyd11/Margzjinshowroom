import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { FileStore, signUpLocal, loginLocal, signSession, verifySession, saveAddressFor, ensureProfile, deleteAccount, createOrder, updateProfile, type Store } from "./index";

let store: Store;
beforeEach(() => { store = new FileStore(mkdtempSync(path.join(tmpdir(), "mza-"))); });
const addr = { fullName: "Ada Obi", phone: "08031234567", line1: "12 Allen Ave", lga: "Ikeja", state: "Lagos" };

describe("local accounts", () => {
  it("signs up, logs in, rejects wrong passwords and duplicate emails", async () => {
    const u = await signUpLocal(store, { email: "Ada@Example.com", password: "correct horse", name: "Ada" });
    expect(u.email).toBe("ada@example.com"); expect(u.passwordHash).toMatch(/^scrypt\$/); expect(u.admin).toBeUndefined();
    expect((await loginLocal(store, "ada@example.com", "correct horse")).uid).toBe(u.uid);
    await expect(loginLocal(store, "ada@example.com", "wrong")).rejects.toMatchObject({ code: "bad_login" });
    await expect(loginLocal(store, "nobody@example.com", "whatever1")).rejects.toMatchObject({ code: "bad_login" });
    await expect(signUpLocal(store, { email: "ada@example.com", password: "another pass", name: "Ada" })).rejects.toMatchObject({ code: "email_taken" });
    await expect(signUpLocal(store, { email: "x@y.com", password: "short", name: "X Y" })).rejects.toMatchObject({ code: "invalid_input" });
  });
  it("only the bootstrap email becomes admin", async () => {
    process.env.ADMIN_BOOTSTRAP_EMAIL = "boss@margzjin.com";
    expect((await signUpLocal(store, { email: "boss@margzjin.com", password: "password123", name: "Boss" })).admin).toBe(true);
    expect((await signUpLocal(store, { email: "evil@margzjin.com", password: "password123", name: "Evil" })).admin).toBeUndefined();
    delete process.env.ADMIN_BOOTSTRAP_EMAIL;
  });
  it("session tokens expire and cannot be tampered with", () => {
    const t = signSession("uid-1", "secret", 1000, 5000);
    expect(verifySession(t, "secret", 5500)).toBe("uid-1");
    expect(verifySession(t, "secret", 7000)).toBeUndefined();
    expect(verifySession(t, "other", 5500)).toBeUndefined();
    expect(verifySession(t.replace("uid-1", "uid-2"), "secret", 5500)).toBeUndefined();
    expect(verifySession(undefined, "secret")).toBeUndefined();
  });
  it("validates saved addresses against the state's LGAs", async () => {
    await expect(saveAddressFor(store, "u1", { ...addr, lga: "Kano Municipal" })).rejects.toMatchObject({ code: "invalid_input" });
    const a = await saveAddressFor(store, "u1", { ...addr, label: "Home" });
    expect((await store.listAddresses("u1")).map((x) => x.id)).toEqual([a.id]);
    await expect(updateProfile(store, "nope", { name: "X Y" })).rejects.toMatchObject({ code: "not_found" });
  });
  it("links orders to the account, claims guest orders only on request, and deletes personal data", async () => {
    const u = await signUpLocal(store, { email: "ada@example.com", password: "password123", name: "Ada" });
    const guest = await createOrder(store, { items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 1 }], email: "ada@example.com", address: addr, acceptTerms: true });
    const mine = await createOrder(store, { items: [{ productId: "relaxed-fleece-jogger", sku: "OLIV-M", qty: 1 }], email: "ada@example.com", address: addr, acceptTerms: true }, new Date(), { uid: u.uid });
    expect((await store.listOrdersByUid(u.uid)).map((o) => o.id)).toEqual([mine.id]); // unverified email: guest order not claimed
    await ensureProfile(store, { uid: u.uid, email: "ada@example.com", emailVerified: true });
    expect((await store.listOrdersByUid(u.uid)).length).toBe(2);
    await saveAddressFor(store, u.uid, addr); await deleteAccount(store, u.uid);
    expect(await store.getUser(u.uid)).toBeUndefined(); expect(await store.listAddresses(u.uid)).toEqual([]);
    expect((await store.getOrder(guest.id))!.uid).toBeUndefined(); expect(await store.getOrder(mine.id)).toBeTruthy();
  });
});
