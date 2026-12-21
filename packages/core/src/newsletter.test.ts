import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { FileStore, subscribeNewsletter, unsubscribeNewsletter, unsubscribeToken, syncToBrevo, type Store } from "./index";

let store: Store;
beforeEach(() => { store = new FileStore(mkdtempSync(path.join(tmpdir(), "mzn-"))); delete process.env.BREVO_API_KEY; });
describe("newsletter", () => {
  it("records consent once, normalises email, and unsubscribes with a valid signed token only", async () => {
    expect((await subscribeNewsletter(store, " Fan@Example.com ", "footer")).created).toBe(true);
    expect((await subscribeNewsletter(store, "fan@example.com", "footer")).created).toBe(false);
    const subs = await store.listSubscribers(); expect(subs).toHaveLength(1); expect(subs[0]).toMatchObject({ email: "fan@example.com", consent: true, source: "footer" });
    await expect(unsubscribeNewsletter(store, "fan@example.com", "bad-token")).rejects.toMatchObject({ code: "invalid_token" });
    await unsubscribeNewsletter(store, "fan@example.com", unsubscribeToken("fan@example.com"));
    expect((await store.listSubscribers())[0]!.unsubscribed).toBe(true);
    await expect(subscribeNewsletter(store, "nope", "x")).rejects.toMatchObject({ code: "invalid_input" });
  });
  it("syncs to Brevo only when configured, with the list id", async () => {
    const calls: any[] = []; const f = (async (u: string, i: any) => { calls.push({ u, i }); return new Response("{}", { status: 201 }); }) as any;
    expect(await syncToBrevo("a@b.co", true, f)).toBe(false); expect(calls).toHaveLength(0);
    process.env.BREVO_API_KEY = "k"; process.env.BREVO_NEWSLETTER_LIST_ID = "7";
    expect(await syncToBrevo("a@b.co", true, f)).toBe(true); expect(JSON.parse(calls[0].i.body).listIds).toEqual([7]); expect(calls[0].i.headers["api-key"]).toBe("k");
    await syncToBrevo("a@b.co", false, f); expect(calls[1].i.method).toBe("PUT"); expect(JSON.parse(calls[1].i.body).emailBlacklisted).toBe(true);
    expect(await syncToBrevo("a@b.co", true, (async () => { throw new Error("down"); }) as any)).toBe(false);
    delete process.env.BREVO_API_KEY; delete process.env.BREVO_NEWSLETTER_LIST_ID;
  });
});
