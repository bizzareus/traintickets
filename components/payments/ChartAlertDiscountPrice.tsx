import { cn } from "@/lib/utils";

export function ChartAlertDiscountPrice({
  price,
  className,
}: {
  price: number;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="text-slate-400 line-through">₹{price * 2}</span>
      <span className="font-bold text-slate-900">₹{price}</span>
      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
        50% off
      </span>
    </span>
  );
}

/** Full-width promo under a Set Alert button. */
export function ChartAlertSaleStrip({
  price,
  className,
}: {
  price: number;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-center text-[11px] font-semibold text-emerald-900",
        className,
      )}
    >
      <span>Introductory pricing </span>
      <span className="font-medium text-emerald-800/80 line-through decoration-emerald-800/80">
        ₹{price * 2}
      </span>
      <span className="text-sm font-bold">₹{price}</span>
    </p>
  );
}
