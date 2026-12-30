import { SafeEmail } from "@/components/SafeEmail";
import { cn } from "@/lib/utils";

/** Shown beside credit sign-in, for a payment that did not land on the account. */
export function CreditSignInHelp({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-slate-500", className)}>
      Paid for credits earlier and having issues? Email{" "}
      <SafeEmail
        email="care@lastberth.com"
        linked
        className="font-medium text-slate-700 underline"
      />
      .
    </p>
  );
}
