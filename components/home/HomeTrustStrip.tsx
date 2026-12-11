import { ShieldCheck, Users, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface HomeTrustStripProps {
  className?: string;
  trustBadgeText?: string;
  trustedByText?: string;
  jugaadText?: string;
  ariaLabel?: string;
}

/**
 * Trust indicator strip displayed directly below the main search bar.
 * Aligns with LastBerth's design language: crisp typography, subtle slate/emerald/amber accents,
 * and responsive horizontal layout.
 */
export function HomeTrustStrip({
  className,
  trustBadgeText = "Live IRCTC Availability",
  trustedByText = "Trusted by 50K+ Travellers",
  jugaadText = "Train travel jugaad",
  ariaLabel = "Platform trust credentials",
}: HomeTrustStripProps) {
  return (
    <div
      className={cn(
        "shadow-2xs backdrop-blur-xs mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl border border-slate-200/80 bg-white/70 px-4 py-2.5 text-xs text-slate-600 sm:mt-3.5 sm:gap-x-6 sm:text-sm",
        className,
      )}
      aria-label={ariaLabel}
    >
      <div className="inline-flex items-center gap-1.5 font-medium text-slate-700">
        <ShieldCheck
          className="h-4 w-4 shrink-0 text-emerald-600"
          aria-hidden="true"
        />
        <span>{trustBadgeText}</span>
      </div>
      <span
        className="hidden select-none text-slate-300 sm:inline"
        aria-hidden="true"
      >
        |
      </span>
      <div className="inline-flex items-center gap-1.5 font-medium text-slate-700">
        <Users className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <span>{trustedByText}</span>
      </div>
      <span
        className="hidden select-none text-slate-300 sm:inline"
        aria-hidden="true"
      >
        |
      </span>
      <div className="inline-flex items-center gap-1.5 font-medium text-slate-700">
        <Sparkles
          className="h-4 w-4 shrink-0 text-amber-500"
          aria-hidden="true"
        />
        <span>{jugaadText}</span>
      </div>
    </div>
  );
}
