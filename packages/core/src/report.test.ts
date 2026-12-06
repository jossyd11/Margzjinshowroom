import { describe, it, expect } from "vitest";
import { redact, reportError } from "./report";

describe("error reporting", () => {
  it("redacts keys, hashes and tokens", () => {
    process.env.REMITA_API_KEY = "super-secret-key-123";
    const hash = "a".repeat(128);
    const out = redact(`failed with super-secret-key-123 hash ${hash} Authorization: remitaConsumerKey=M,remitaConsumerToken=abcdef123 Bearer tok_abc.def apiKey=ZZZZZZZZ1234`);
    expect(out).not.toContain("super-secret-key-123"); expect(out).not.toContain(hash); expect(out).not.toContain("abcdef123"); expect(out).not.toContain("tok_abc"); expect(out).not.toContain("ZZZZZZZZ1234");
    delete process.env.REMITA_API_KEY;
  });
  it("posts a redacted event to the DSN host and stays silent without a DSN", async () => {
    const calls: any[] = []; const f = (async (u: string, i: any) => { calls.push({ u, i }); return new Response("{}"); }) as any;
    delete process.env.SENTRY_DSN; await reportError(new Error("x"), {}, f); expect(calls).toHaveLength(0);
    process.env.SENTRY_DSN = "https://pubkey@o1.ingest.sentry.io/42";
    await reportError(new Error(`boom ${"b".repeat(128)}`), { route: "checkout" }, f);
    expect(calls[0].u).toBe("https://o1.ingest.sentry.io/api/42/store/?sentry_key=pubkey&sentry_version=7");
    expect(calls[0].i.body).not.toContain("b".repeat(128)); expect(JSON.parse(calls[0].i.body).tags.route).toBe("checkout");
    delete process.env.SENTRY_DSN;
  });
});
