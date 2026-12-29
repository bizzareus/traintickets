"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { signInWithContact } from "@/lib/search-credits";
import { isValidEmail, normalizeEmailInput } from "@/lib/validation";

type ContactSignInDialogProps = {
  open: boolean;
  onClose: () => void;
  onSignedIn?: () => void;
  source?: string;
};

/**
 * Unverified email/phone sign-in for search credits — no OTP, no Auth0 redirect.
 * One field; the backend detects mobile vs email.
 */
export function ContactSignInDialog({
  open,
  onClose,
  onSignedIn,
  source,
}: ContactSignInDialogProps) {
  const titleId = useId();
  const contactId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [contact, setContact] = useState("");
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
    setContact("");
    onClose();
  }, [onClose]);

  const submit = useCallback(async () => {
    const value = contact.includes("@")
      ? normalizeEmailInput(contact).toLowerCase()
      : contact.trim();
    if (!value) {
      setError("Enter a mobile number or email to sign in.");
      return;
    }
    if (value.includes("@") && !isValidEmail(value)) {
      setError("Enter a valid email address.");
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
      await signInWithContact({ contact: value });
      onSignedIn?.();
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }, [contact, handleClose, onSignedIn, source]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="backdrop:backdrop-blur-xs m-auto max-h-[92dvh] w-[min(100vw-1.5rem,24rem)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50"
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

          <div className="mt-4">
            <label
              htmlFor={contactId}
              className="block text-xs font-medium text-slate-700"
            >
              Mobile or email
            </label>
            <input
              id={contactId}
              type="text"
              autoComplete="username"
              inputMode="email"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="9876543210 or you@example.com"
              aria-describedby={error ? errorId : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:font-normal placeholder:text-slate-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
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
