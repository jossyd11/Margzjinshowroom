import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret, defineString } from "firebase-functions/params";
import { AppError, FirestoreStoreLazy, createOrder, startPayment, confirmPayment, reconcilePending, RemitaProvider, subscribeNewsletter, type PaymentProvider } from "./deps";

// Secrets live in Secret Manager: `firebase functions:secrets:set REMITA_API_KEY` (per project, never in git).
const REMITA_API_KEY = defineSecret("REMITA_API_KEY");
const REMITA_MERCHANT_ID = defineSecret("REMITA_MERCHANT_ID");
const REMITA_SERVICE_TYPE_ID = defineSecret("REMITA_SERVICE_TYPE_ID");
const REMITA_API_BASE_URL = defineString("REMITA_API_BASE_URL");
const REMITA_CHECKOUT_BASE_URL = defineString("REMITA_CHECKOUT_BASE_URL", { default: "https://remitademo.net" });
const REMITA_RETURN_URL = defineString("REMITA_RETURN_URL");
const PENDING_MINUTES = defineString("PENDING_ORDER_RECONCILE_MINUTES", { default: "10" });

const secrets = [REMITA_API_KEY, REMITA_MERCHANT_ID, REMITA_SERVICE_TYPE_ID];
const store = () => FirestoreStoreLazy();
function provider(): PaymentProvider {
  return new RemitaProvider({
    apiBaseUrl: REMITA_API_BASE_URL.value(), checkoutBaseUrl: REMITA_CHECKOUT_BASE_URL.value(),
    merchantId: REMITA_MERCHANT_ID.value(), serviceTypeId: REMITA_SERVICE_TYPE_ID.value(), apiKey: REMITA_API_KEY.value(),
  });
}
function wrap<T>(fn: () => Promise<T>): Promise<T> {
  return fn().catch((e) => {
    if (e instanceof AppError) throw new HttpsError(e.status === 404 ? "not-found" : e.status === 409 ? "failed-precondition" : "invalid-argument", e.message);
    console.error(e); throw new HttpsError("internal", "Something went wrong");
  });
}
const opts = { secrets, enforceAppCheck: true, region: "europe-west1" } as const;

/** Callable: cart + address in, checkout URL out. Totals are recomputed on the server. */
export const createOrderAndPay = onCall(opts, (req: CallableRequest) => wrap(async () => {
  const s = await store();
  const order = await createOrder(s, req.data);
  if (order.newsletterOptIn) await subscribeNewsletter(s, order.customer.email, "checkout").catch(() => undefined);
  const pay = await startPayment(s, provider(), order.id, `${REMITA_RETURN_URL.value()}?order=${order.id}`);
  return { orderId: order.id, total: order.total, checkoutUrl: pay.checkoutUrl };
}));

/** Callable: the return page asks the server to verify. Marks paid only if the Remita status matches reference and amount. */
export const confirmPaymentCall = onCall(opts, (req: CallableRequest) => wrap(async () => {
  const { orderId, rrr } = (req.data ?? {}) as { orderId?: string; rrr?: string };
  const r = await confirmPayment(await store(), { remita: provider() }, { orderId, rrr });
  return { orderId: r.orderId, status: r.status, result: r.result };
}));

/** Safety net for customers who close the tab after paying. */
export const reconcilePendingJob = onSchedule({ schedule: "every 10 minutes", secrets, region: "europe-west1" }, async () => {
  const out = await reconcilePending(await store(), { remita: provider() }, { minutes: Number(PENDING_MINUTES.value()) });
  console.log("[reconcile]", JSON.stringify(out));
});
