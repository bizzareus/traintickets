"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { signInWithContact } from "@/lib/search-credits";

type ContactSignInDialogProps = {
  open: boolean;
  onClose: () => void;
  onSignedIn?: () => void;
  source?: string;
};

/**
 * Unverified email/phone sign-in for search credits — no OTP, no Auth0 redirect.
 */
export function ContactSignInDialog({
  open,
  onClose,
  onSignedIn,
  source,
}: ContactSignInDialogProps) {
  const titleId = useId();
  const mobileId = useId();
  const emailId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          /* ignore */
        }
      }
      return;
    }
    if (dialog.open) dialog.close();
  }, [open]);

  const handleClose = useCallback(() => {
    setBusy(false);
    setError(null);
    onClose();
  }, [onClose]);

  const submit = useCallback(async () => {
    const contactMobile = mobile.trim();
    const contactEmail = email.trim();
    if (!contactMobile && !contactEmail) {
      setError("Enter a mobile number or email to sign in.");
      return;
    }
    setBusy(true);
    setError(null);
    trackAnalyticsEvent({
      name: "search_credits_login_clicked",
      properties: {
        source: source ?? "contact_signin_dialog",
        return_to:
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : "/",
      },
    });
    try {
      await signInWithContact({
        ...(contactMobile ? { contactMobile } : {}),
        ...(contactEmail ? { contactEmail } : {}),
      });
      onSignedIn?.();
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }, [email, handleClose, mobile, onSignedIn, source]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="backdrop:backdrop-blur-xs m-auto w-[min(100vw-1.5rem,24rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50"
    >
      {!open ? null : (
        <form
          className="p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                Search Credits
              </p>
              <h2
                id={titleId}
                className="mt-1 text-lg font-bold text-slate-900"
              >
                Sign in
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close sign in"
              className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              ✕
            </button>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Enter the mobile number or email you use for credits. No OTP or
            verification code — we keep the wallet on this contact.
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor={mobileId}
                className="block text-xs font-medium text-slate-700"
              >
                Mobile number
              </label>
              <input
                id={mobileId}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="9876543210"
                aria-describedby={error ? errorId : undefined}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>
            <div>
              <label
                htmlFor={emailId}
                className="block text-xs font-medium text-slate-700"
              >
                Email
              </label>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-describedby={error ? errorId : undefined}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400/60 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>
          </div>

          {error && (
            <p
              id={errorId}
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Continue"}
          </button>
        </form>
      )}
    </dialog>
  );
}
