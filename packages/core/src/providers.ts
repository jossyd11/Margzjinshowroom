import type { Order, PaymentAttempt } from "@margzjin/shared";

export type GatewayState = "successful" | "pending" | "failed";
export interface CheckoutResult { rrr: string; checkoutUrl: string }
export interface StatusResult { state: GatewayState; amount?: number; reference?: string; rrr?: string }

/** All gateways implement this. Amounts are kobo at this boundary; adapters convert at the edge. */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: { order: Order; attempt: PaymentAttempt; returnUrl: string }): Promise<CheckoutResult>;
  queryStatus(input: { rrr?: string; reference: string; orderId: string }): Promise<StatusResult>;
  /** Returns identifiers from a gateway notification, or null if it fails verification. Caller still confirms via queryStatus. */
  verifyNotification(body: unknown, headers: Record<string, string | undefined>): Promise<{ rrr?: string; reference?: string } | null>;
  refund(input: { order: Order; attempt: PaymentAttempt; amount: number }): Promise<{ manual: boolean; note: string }>;
}
