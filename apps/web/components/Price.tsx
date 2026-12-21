import { formatNaira, type PriceView } from "@margzjin/shared";
export function Price({ view, size = "md" }: { view: PriceView; size?: "md" | "lg" }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={size === "lg" ? "text-2xl font-bold" : "font-semibold"}>{formatNaira(view.price)}</span>
      {view.onSale && (<>
        <s className="text-muted" aria-label={`Was ${formatNaira(view.original)}`}>{formatNaira(view.original)}</s>
        <span className="rounded-sm bg-accent px-1.5 py-0.5 text-xs font-bold text-white">-{view.percent}%</span>
      </>)}
    </div>
  );
}
