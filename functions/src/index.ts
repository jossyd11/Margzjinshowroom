import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret, defineString } from "firebase-functions/params";
import { AppError, FirestoreStoreLazy, createOrder, startPayment, confirmPayment, reconcilePending, RemitaProvider, subscribeNewsletter, releaseExpiredHolds, sendDropNotifications, reportError, type PaymentProvider } from "./deps";
import { v1 as firestoreAdmin } from "@google-cloud/firestore";

// Secrets live in Secret Manager: `firebase functions:secrets:set REMITA_API_KEY` (per project, never in git).
const REMITA_API_KEY = defineSecret("REMITA_API_KEY");
const REMITA_MERCHANT_ID = defineSecret("REMITA_MERCHANT_ID");
const REMITA_SERVICE_TYPE_ID = defineSecret("REMITA_SERVICE_TYPE_ID");
const REMITA_API_BASE_URL = defineString("REMITA_API_BASE_URL");
const REMITA_CHECKOUT_BASE_URL = defineString("REMITA_CHECKOUT_BASE_URL", { default: "https://remitademo.net" });
const REMITA_RETURN_URL = defineString("REMITA_RETURN_URL");
const SITE_URL = defineString("NEXT_PUBLIC_SITE_URL");
const BACKUP_BUCKET = defineString("BACKUP_BUCKET", { default: "" });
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
    void reportError(e, { layer: "functions" }); throw new HttpsError("internal", "Something went wrong");
  });
}
const opts = { secrets, enforceAppCheck: true, region: "europe-west1" } as const;

/** Callable: cart + address in, checkout URL out. Totals are recomputed on the server. */
export const createOrderAndPay = onCall(opts, (req: CallableRequest) => wrap(async () => {
  const s = await store();
  const order = await createOrder(s, req.data, new Date(), { uid: req.auth?.uid });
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
  const s = await store(); const p = { remita: provider() };
  const holds = await releaseExpiredHolds(s, p);
  const out = await reconcilePending(s, p, { minutes: Number(PENDING_MINUTES.value()) });
  const emails = await sendDropNotifications(s, SITE_URL.value());
  console.log("[reconcile]", JSON.stringify({ ...out, holds, emails }));
});

/** Daily Firestore export to Cloud Storage. Set BACKUP_BUCKET (e.g. gs://margzjin-prod-backups) and grant the function's service account
 * roles/datastore.importExportAdmin plus write access to the bucket. Test a restore once with `gcloud firestore import`. */
export const backupFirestoreJob = onSchedule({ schedule: "every day 02:00", timeZone: "Africa/Lagos", region: "europe-west1" }, async () => {
  const bucket = BACKUP_BUCKET.value(); if (!bucket) { console.warn("[backup] BACKUP_BUCKET not set; skipping"); return; }
  const project = process.env.GCLOUD_PROJECT ?? process.env.GCP_PROJECT; const client = new firestoreAdmin.FirestoreAdminClient();
  const [op] = await client.exportDocuments({ name: client.databasePath(project!, "(default)"), outputUriPrefix: `${bucket}/${new Date().toISOString().slice(0, 10)}`, collectionIds: [] });
  console.log("[backup] started", op.name);
});
