// Single import point for workspace packages (bundled into lib/index.js by esbuild).
export { AppError, createOrder, startPayment, confirmPayment, reconcilePending, RemitaProvider, subscribeNewsletter, releaseExpiredHolds, sendDropNotifications, reportError } from "@margzjin/core";
export type { PaymentProvider } from "@margzjin/core";
import { FirestoreStore } from "@margzjin/core/src/firestore-store";
let s: FirestoreStore | undefined;
export const FirestoreStoreLazy = async () => (s ??= new FirestoreStore());
