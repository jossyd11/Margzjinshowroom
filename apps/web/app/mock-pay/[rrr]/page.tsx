import { notFound } from "next/navigation";
import { formatNaira } from "@margzjin/shared";
import { getMockProvider } from "@margzjin/core";
import { MockPayButtons } from "./buttons";

export const dynamic = "force-dynamic";
export default async function MockPay({ params }: { params: Promise<{ rrr: string }> }) {
  if (process.env.PAYMENT_PROVIDER && process.env.PAYMENT_PROVIDER !== "mock") notFound();
  const { rrr } = await params;
  const rec = await getMockProvider().get(rrr);
  if (!rec) notFound();
  return (
    <div className="mx-auto max-w-md space-y-4 border border-line bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-accent">Mock gateway (development only)</p>
      <h1 className="font-display text-2xl">Pay {formatNaira(rec.amount)}</h1>
      <p className="text-sm text-muted">RRR {rrr} · Order {rec.orderId}</p>
      <p className="text-sm">This stands in for Remita's hosted page. Choose an outcome. You can also close this tab to simulate an abandoned payment; the reconcile job will pick it up.</p>
      <MockPayButtons rrr={rrr} orderId={rec.orderId} />
    </div>
  );
}
