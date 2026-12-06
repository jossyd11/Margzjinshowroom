import { promises as fs } from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";
import type { PaymentProvider, StatusResult, GatewayState } from "./providers";

interface Rec { reference: string; amount: number; state: GatewayState; orderId: string }

const g = globalThis as unknown as { __mzMockLock?: Promise<unknown> };
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = (g.__mzMockLock ?? Promise.resolve()).then(fn, fn);
  g.__mzMockLock = run.catch(() => undefined);
  return run;
}

/**
 * Stand-in gateway for development and demos (PAYMENT_PROVIDER=mock).
 * It mimics Remita's flow: an RRR, a hosted pay page, and a status query.
 */
export class MockProvider implements PaymentProvider {
  readonly name = "mock";
  private file: string;
  constructor(private dir: string, private siteUrl: string) { this.file = path.join(dir, "mock-gateway.json"); }
  private async load(): Promise<Record<string, Rec>> { try { return JSON.parse(await fs.readFile(this.file, "utf8")); } catch { return {}; } }
  private async save(d: Record<string, Rec>) { await fs.mkdir(this.dir, { recursive: true }); await fs.writeFile(this.file, JSON.stringify(d)); }

  async createCheckout({ order, attempt }: Parameters<PaymentProvider["createCheckout"]>[0]) {
    const rrr = String(randomInt(100000000000, 999999999999));
    await locked(async () => {
      const d = await this.load();
      d[rrr] = { reference: attempt.reference, amount: attempt.amount, state: "pending", orderId: order.id };
      await this.save(d);
    });
    return { rrr, checkoutUrl: `${this.siteUrl}/mock-pay/${rrr}` };
  }
  async queryStatus({ rrr }: { rrr?: string }): Promise<StatusResult> {
    const rec = rrr ? (await this.load())[rrr] : undefined;
    if (!rec) return { state: "failed" };
    return { state: rec.state, amount: rec.amount, reference: rec.reference, rrr };
  }
  async get(rrr: string) { return (await this.load())[rrr]; }
  setState(rrr: string, state: GatewayState) {
    return locked(async () => {
      const d = await this.load(); const r = d[rrr]; if (!r) throw new Error("unknown rrr");
      if (r.state === "pending") r.state = state; await this.save(d);
    });
  }
  async verifyNotification() { return null; }
  async refund() { return { manual: false, note: "Mock refund recorded" }; }
}
