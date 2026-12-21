import { describe, it, beforeAll, afterAll, beforeEach } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { doc, getDoc, setDoc, updateDoc, collection, getDocs, addDoc } from "firebase/firestore";
import { ref, get, set } from "firebase/database";
import { ref as sref, uploadBytes, getBytes } from "firebase/storage";

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "margzjin-rules-test",
    firestore: { rules: readFileSync("firebase/firestore.rules", "utf8") },
    database: { rules: readFileSync("firebase/database.rules.json", "utf8") },
    storage: { rules: readFileSync("firebase/storage.rules", "utf8") },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "products/pub"), { status: "published", name: "P" });
    await setDoc(doc(db, "products/draft"), { status: "draft", name: "D" });
    await setDoc(doc(db, "orders/o1"), { uid: "alice", total: 100, status: "paid" });
    await setDoc(doc(db, "orders/o2"), { uid: "bob", total: 100, status: "paid" });
    await setDoc(doc(db, "coupons/X"), { code: "X" });
    await setDoc(doc(db, "subscribers/a"), { email: "a@b.c" });
  });
});
const anon = () => env.unauthenticatedContext().firestore();
const user = (uid: string) => env.authenticatedContext(uid).firestore();
const admin = () => env.authenticatedContext("root", { admin: true }).firestore();

describe("firestore rules", () => {
  it("anyone reads published products, not drafts", async () => {
    await assertSucceeds(getDoc(doc(anon(), "products/pub")));
    await assertFails(getDoc(doc(anon(), "products/draft")));
    await assertSucceeds(getDoc(doc(admin(), "products/draft")));
  });
  it("non-admins cannot write products; admins can", async () => {
    await assertFails(setDoc(doc(anon(), "products/x"), { status: "published" }));
    await assertFails(updateDoc(doc(user("alice"), "products/pub"), { name: "hack" }));
    await assertSucceeds(setDoc(doc(admin(), "products/x"), { status: "draft" }));
  });
  it("customers read only their own orders and can never write orders", async () => {
    await assertSucceeds(getDoc(doc(user("alice"), "orders/o1")));
    await assertFails(getDoc(doc(user("alice"), "orders/o2")));
    await assertFails(getDoc(doc(anon(), "orders/o1")));
    await assertFails(updateDoc(doc(user("alice"), "orders/o1"), { status: "paid", total: 1 }));
    await assertFails(setDoc(doc(user("alice"), "orders/new"), { uid: "alice" }));
    await assertFails(getDocs(collection(user("alice"), "orders")));
    await assertSucceeds(getDoc(doc(admin(), "orders/o2")));
    await assertFails(updateDoc(doc(admin(), "orders/o2"), { status: "refunded" })); // only functions write orders
  });
  it("admin-only data is closed to non-admins", async () => {
    for (const p of ["coupons/X", "subscribers/a"]) {
      await assertFails(getDoc(doc(anon(), p))); await assertFails(getDoc(doc(user("alice"), p)));
    }
    await assertFails(addDoc(collection(user("alice"), "auditLog"), { a: 1 }));
    await assertFails(addDoc(collection(anon(), "subscribers"), { email: "x@y.z" }));
    await assertFails(getDoc(doc(user("alice"), "inventoryMovements/m")));
    await assertSucceeds(getDoc(doc(admin(), "coupons/X")));
  });
  it("users own their profile but cannot grant themselves roles", async () => {
    await assertSucceeds(setDoc(doc(user("alice"), "users/alice"), { name: "A" }));
    await assertFails(setDoc(doc(user("alice"), "users/bob"), { name: "A" }));
    await assertFails(setDoc(doc(user("alice"), "users/alice"), { name: "A", admin: true }));
    await assertFails(updateDoc(doc(user("alice"), "users/alice"), { role: "admin" }));
    await assertSucceeds(setDoc(doc(user("alice"), "users/alice/addresses/h"), { line1: "x" }));
    await assertFails(getDoc(doc(user("bob"), "users/alice/addresses/h")));
  });
  it("existing profiles: owner can edit name, cannot add role/admin", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "users/alice"), { name: "A" }); });
    await assertSucceeds(updateDoc(doc(user("alice"), "users/alice"), { name: "Alice" }));
    await assertFails(updateDoc(doc(user("alice"), "users/alice"), { role: "admin" }));
    await assertFails(updateDoc(doc(user("alice"), "users/alice"), { admin: true }));
    await assertFails(updateDoc(doc(user("bob"), "users/alice"), { name: "x" }));
  });
  it("drops are public to read, writable only by admins; notify list and flags are protected", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "drops/d1"), { unitsLeft: 3 }); await setDoc(doc(ctx.firestore(), "dropNotify/x"), { email: "a@b.c" }); });
    await assertSucceeds(getDoc(doc(anon(), "drops/d1")));
    await assertFails(updateDoc(doc(user("alice"), "drops/d1"), { unitsLeft: 999 }));
    await assertSucceeds(updateDoc(doc(admin(), "drops/d1"), { totalUnits: 10 })); // admin console may edit drop settings
    await assertFails(getDoc(doc(anon(), "dropNotify/x"))); await assertFails(getDoc(doc(admin(), "dropNotify/x")));
    await assertFails(setDoc(doc(user("alice"), "config/flags"), { drops: true }));
  });
  it("unknown collections are denied", async () => {
    await assertFails(getDoc(doc(admin(), "secrets/x")));
  });
});

describe("realtime database rules", () => {
  it("drop counters are public-read, never client-writable", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), "drops/d1/unitsLeft"), 5); });
    await assertSucceeds(get(ref(env.unauthenticatedContext().database(), "drops/d1/unitsLeft")));
    await assertFails(set(ref(env.authenticatedContext("root", { admin: true }).database(), "drops/d1/unitsLeft"), 0));
    await assertFails(get(ref(env.unauthenticatedContext().database(), "private")));
  });
});

describe("storage rules", () => {
  const png = new Uint8Array([1, 2, 3]);
  it("public read, admin-only image upload with type limits", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await uploadBytes(sref(ctx.storage(), "products/p1/i1/original"), png, { contentType: "image/png" }); });
    await assertSucceeds(getBytes(sref(env.unauthenticatedContext().storage(), "products/p1/i1/original")));
    await assertFails(uploadBytes(sref(env.authenticatedContext("alice").storage(), "products/p1/i2/original"), png, { contentType: "image/png" }));
    await assertSucceeds(uploadBytes(sref(env.authenticatedContext("root", { admin: true }).storage(), "products/p1/i2/original"), png, { contentType: "image/png" }));
    await assertFails(uploadBytes(sref(env.authenticatedContext("root", { admin: true }).storage(), "products/p1/i3/original"), png, { contentType: "text/html" }));
  });
});
