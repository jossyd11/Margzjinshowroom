import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/auth";
import { saveFlags } from "../actions";
import { Notice } from "../Notice";

export default async function Settings({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin(); const { ok, err } = await searchParams;
  const f = await (await getStore()).getFlags();
  return (
    <form action={saveFlags} className="max-w-md space-y-4"><h1 className="font-display text-3xl">Settings</h1><Notice ok={ok} err={err} />
      <p className="text-sm text-muted">Kill switches. Turning one off stops new orders for that type immediately, with no deploy. Existing paid orders are unaffected.</p>
      <label className="flex items-center gap-2"><input type="checkbox" name="preorders" defaultChecked={f.preorders} /> Pre-orders enabled</label>
      <label className="flex items-center gap-2"><input type="checkbox" name="drops" defaultChecked={f.drops} /> Limited drops enabled</label>
      <button className="btn">Save</button></form>
  );
}
