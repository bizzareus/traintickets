import { cn } from "@/lib/utils";

/**
 * Shown instead of the Auth0 sign-in CTA when the deployment has no `AUTH0_*`
 * env vars: `/auth/login` would 404, and credit purchases require sign-in.
 */
export function SignInUnavailable({ className }: { className?: string }) {
  return (
    <p
      role="status"
      className={cn(
        "rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900",
        className,
      )}
    >
      Sign-in is temporarily unavailable, so credit purchases are paused. Please
      try again shortly.
    </p>
  );
}
