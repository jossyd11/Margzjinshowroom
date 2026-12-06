import { unsubscribeNewsletter, AppError } from "@margzjin/core";
import { getStore } from "@/lib/server";

export const metadata = { title: "Unsubscribe", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Unsub({ searchParams }: { searchParams: Promise<{ e?: string; t?: string }> }) {
  const { e, t } = await searchParams; let msg = "You have been unsubscribed. We're sorry to see you go.";
  try { if (!e || !t) throw new AppError("invalid_token", "This unsubscribe link is not valid"); await unsubscribeNewsletter(await getStore(), e, t); }
  catch (er) { msg = er instanceof AppError ? er.message : "Something went wrong. Email our support address and we'll remove you."; }
  return <div className="mx-auto max-w-md py-16 text-center"><h1 className="font-display text-3xl">Newsletter</h1><p className="mt-3 text-muted">{msg}</p></div>;
}
