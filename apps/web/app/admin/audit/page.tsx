import { getStore } from "@/lib/server";
import { requireAdmin } from "@/lib/admin-auth";
import { fmtDateTime } from "@/lib/format";
export default async function Audit() {
  await requireAdmin();
  const list = await (await getStore()).listAudit(200);
  return (<div className="space-y-4"><h1 className="font-display text-3xl">Audit log</h1>
    <ul className="divide-y divide-line border border-line bg-white text-sm">{list.map((a) => <li key={a.id} className="p-3"><b>{a.action}</b> on {a.target} by {a.actor} <span className="text-muted">· {fmtDateTime(a.at)}</span></li>)}{list.length === 0 && <li className="p-6 text-center text-muted">Nothing yet.</li>}</ul></div>);
}
