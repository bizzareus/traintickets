import posthog from "posthog-js";
import { debugLogAnalytics, posthogApiHost } from "./config";
import { isBrowserOnLocalhost } from "@/lib/observability";

/**
 * Lazy browser init: call from a client `useEffect` after the first commit so
 * PostHog does not inject scripts (e.g. surveys) while React is still hydrating
 * server HTML — that DOM churn caused mismatches next to JSON-LD in layout.
 * Events before init queue on the shared client.
 */
const POSTHOG_KEY =
  typeof process !== "undefined"
    ? (process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() ?? "")
    : "";

declare global {
  interface Window {
    /** Set after init so DevTools can run `posthog.debug()` like the snippet does. */
    posthog?: typeof posthog;
  }
}

let initCalled = false;

export function initPosthogBrowser(): void {
  if (typeof window === "undefined") return;
  if (!POSTHOG_KEY) {
    debugLogAnalytics(
      "init skipped: NEXT_PUBLIC_POSTHOG_KEY missing from build",
    );
    return;
  }

  const isAdminPath = window.location.pathname.startsWith("/admin");
  const isAdminUser = window.localStorage.getItem("admin") === "true";
  const shouldOptOut = isBrowserOnLocalhost() || isAdminPath || isAdminUser;
  const isBlogPath = window.location.pathname.startsWith("/blog");
  const disableSessionRecording = shouldOptOut || isBlogPath;

  if (initCalled) return;
  initCalled = true;

  try {
    if (!(posthog as { __loaded?: boolean }).__loaded) {
      posthog.init(POSTHOG_KEY, {
        api_host: posthogApiHost(),
        capture_pageview: false,
        capture_pageleave: true,
        disable_session_recording: disableSessionRecording,
        enable_recording_console_log: !disableSessionRecording,
        session_recording: {
          maskAllInputs: false,
          maskInputOptions: {
            password: true,
          },
        },
        // Attribute LCP/INP to elements + timing phases for CWV debugging in PostHog.
        capture_performance: {
          web_vitals: true,
          web_vitals_attribution: ["LCP", "INP"],
        },
        disable_surveys: true,
        autocapture: false,
        persistence: "localStorage+cookie",
      });

      if (shouldOptOut) {
        posthog.opt_out_capturing();
      }
      debugLogAnalytics("PostHog init", {
        host: posthogApiHost(),
        optedOut: shouldOptOut,
      });
    }
    window.posthog = posthog;
  } catch (err) {
    initCalled = false;
    console.warn("[analytics] PostHog init failed", err);
  }
}

/** Ids the purchase API needs so server flags + conversion share this browser. */
export function readPosthogFlagIdentity(): {
  posthogDistinctId?: string;
  posthogAnonDistinctId?: string;
} {
  if (typeof window === "undefined") return {};
  try {
    const posthogDistinctId = posthog.get_distinct_id()?.trim();
    const anon = posthog.get_property?.("$anon_distinct_id");
    const posthogAnonDistinctId = typeof anon === "string" ? anon.trim() : "";
    return {
      ...(posthogDistinctId ? { posthogDistinctId } : {}),
      ...(posthogAnonDistinctId && posthogAnonDistinctId !== posthogDistinctId
        ? { posthogAnonDistinctId }
        : {}),
    };
  } catch {
    return {};
  }
}

export { posthog };
