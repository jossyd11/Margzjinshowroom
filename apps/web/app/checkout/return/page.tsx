import { ReturnStatus } from "./status";
export const metadata = { title: "Payment status", robots: { index: false } };
export default async function Return({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // Remita may append RRR / orderID. We only use them to ask the server to verify; the browser never marks anything paid.
  const rrr = sp.RRR ?? sp.rrr; const order = sp.order ?? sp.orderID ?? sp.orderId;
  return <ReturnStatus orderId={order} rrr={rrr && /^\d{6,20}$/.test(rrr) ? rrr : undefined} />;
}
