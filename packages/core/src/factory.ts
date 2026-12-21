import path from "node:path";
import type { Store } from "./store";
import type { PaymentProvider } from "./providers";
import { FileStore } from "./file-store";
import { MockProvider } from "./mock-provider";
import { RemitaProvider } from "./remita-provider";

const g = globalThis as unknown as { __mzStore?: Store; __mzMock?: MockProvider };
const dataDir = () => process.env.DATA_DIR ?? path.join(process.cwd(), ".data");

/** STORE=file (default, local dev/demo) | firestore (Firebase project or emulator). */
export async function getStore(): Promise<Store> {
  if (g.__mzStore) return g.__mzStore;
  if (process.env.STORE === "firestore") {
    const { FirestoreStore } = await import("./firestore-store");
    g.__mzStore = new FirestoreStore();
  } else g.__mzStore = new FileStore(dataDir());
  return g.__mzStore;
}

export function getMockProvider(): MockProvider {
  return (g.__mzMock ??= new MockProvider(dataDir(), process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"));
}

/** PAYMENT_PROVIDER=mock (default outside production) | remita */
export function getProviders(): { active: PaymentProvider; all: Record<string, PaymentProvider> } {
  const all: Record<string, PaymentProvider> = {};
  const name = process.env.PAYMENT_PROVIDER ?? "mock";
  if (name === "remita" || process.env.REMITA_MERCHANT_ID) {
    const need = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`${k} is not set`); return v; };
    if (name === "remita") {
      all.remita = new RemitaProvider({
        apiBaseUrl: need("REMITA_API_BASE_URL"), checkoutBaseUrl: process.env.REMITA_CHECKOUT_BASE_URL ?? "https://remitademo.net",
        merchantId: need("REMITA_MERCHANT_ID"), serviceTypeId: need("REMITA_SERVICE_TYPE_ID"), apiKey: need("REMITA_API_KEY"),
        apiToken: process.env.REMITA_API_TOKEN,
      });
    }
  }
  if (name === "mock") {
    if (process.env.NEXT_PUBLIC_APP_ENV === "production") throw new Error("PAYMENT_PROVIDER=mock is not allowed in production");
    all.mock = getMockProvider();
  }
  const active = all[name];
  if (!active) throw new Error(`Unknown PAYMENT_PROVIDER: ${name}`);
  return { active, all };
}
