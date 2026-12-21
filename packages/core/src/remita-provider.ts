import { koboToNairaString, assertKobo } from "@margzjin/shared";
import type { PaymentProvider, StatusResult } from "./providers";
import { rrrGenerationHash, statusHash, checkoutHash, initAuthHeader, parseMaybeJsonp } from "./remita-signing";

export interface RemitaConfig {
  apiBaseUrl: string; checkoutBaseUrl: string; merchantId: string; serviceTypeId: string; apiKey: string;
  apiToken?: string; fetchImpl?: typeof fetch;
}

/** Remita RRR adapter. Amounts: kobo in, naira strings out (TODO(confirm): unit used by your Remita product). */
export class RemitaProvider implements PaymentProvider {
  readonly name = "remita";
  constructor(private c: RemitaConfig) {}
  private f = (...a: Parameters<typeof fetch>) => (this.c.fetchImpl ?? fetch)(...a);

  async createCheckout({ order, attempt, returnUrl }: Parameters<PaymentProvider["createCheckout"]>[0]) {
    const { merchantId, serviceTypeId, apiKey } = this.c;
    const amount = koboToNairaString(assertKobo(attempt.amount));
    const token = rrrGenerationHash({ merchantId, serviceTypeId, orderId: attempt.reference, amount, apiKey });
    // TODO(confirm-with-remita): endpoint path for RRR generation on your product/version.
    const url = `${this.c.apiBaseUrl}/remita/exapp/api/v1/send/api/echannelsvc/merchant/api/paymentinit`;
    const res = await this.f(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: initAuthHeader(merchantId, token) },
      body: JSON.stringify({
        serviceTypeId, amount, orderId: attempt.reference,
        payerName: order.customer.name, payerEmail: order.customer.email, payerPhone: order.customer.phone,
        description: `MARGZJIN order ${order.id}`,
      }),
    });
    const body = parseMaybeJsonp(await res.text());
    const rrr: string | undefined = body?.RRR ?? body?.rrr;
    if (!rrr) throw new Error(`Remita did not return an RRR (status ${body?.statuscode ?? res.status})`);
    const hash = checkoutHash({ merchantId, rrr, apiKey });
    // TODO(confirm-with-remita): hosted checkout URL shape and how the return URL is registered.
    const checkoutUrl = `${this.c.checkoutBaseUrl}/ecomm/${merchantId}/${rrr}/${hash}/payment.reg?responseurl=${encodeURIComponent(returnUrl)}`;
    return { rrr, checkoutUrl };
  }

  async queryStatus({ rrr, reference }: { rrr?: string; reference: string; orderId: string }): Promise<StatusResult> {
    const { merchantId, apiKey } = this.c;
    let url: string;
    let hash: string;
    if (rrr) {
      hash = statusHash({ rrr, apiKey, merchantId });
      url = `${this.c.apiBaseUrl}/remita/exapp/api/v1/send/api/echannelsvc/${merchantId}/${rrr}/${hash}/status.reg`;
    } else {
      // status by order id: hash = sha512(orderId + apiKey + merchantId)
      hash = statusHash({ rrr: reference, apiKey, merchantId });
      url = `${this.c.apiBaseUrl}/remita/exapp/api/v1/send/api/echannelsvc/${merchantId}/${reference}/${hash}/orderstatus.reg`;
    }
    const res = await this.f(url, { headers: { "Content-Type": "application/json", Authorization: initAuthHeader(merchantId, hash) } });
    const body = parseMaybeJsonp(await res.text());
    // "00" and "01" are the success codes in Remita's status responses. TODO(confirm-with-remita)
    const code = String(body?.status ?? "");
    const state = code === "00" || code === "01" ? "successful" : code === "021" || code === "020" ? "pending" : "failed";
    const naira = body?.amount != null ? Number(body.amount) : undefined;
    return {
      state, rrr: body?.RRR ?? rrr, reference: body?.orderId ?? undefined,
      amount: naira != null && Number.isFinite(naira) ? Math.round(naira * 100) : undefined,
    };
  }
  async verifyNotification() { return null; /* TODO: only if notifications are enabled on the account */ }
  async refund() { return { manual: true, note: "Refund this payment from the Remita dashboard, then mark the order refunded." }; }
}
