export function Notice({ ok, err }: { ok?: string; err?: string }) {
  if (ok) return <p role="status" className="border border-green-700 bg-green-50 p-3 text-sm text-green-900">{ok}</p>;
  if (err) return <p role="alert" className="border border-accent bg-white p-3 text-sm text-accent">{err}</p>;
  return null;
}
