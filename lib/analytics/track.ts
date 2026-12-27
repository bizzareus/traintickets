import { debugLogAnalytics, isAnalyticsEnabled } from "./config";
import type { AnalyticsEvent } from "./events";
import { posthog } from "./posthog-client";

function scheduleNonBlocking(fn: () => void): void {
  if (typeof requestIdleCallback !== "undefined") {
    requestIdleCallback(fn, { timeout: 300 });
  } else {
    setTimeout(fn, 0);
  }
}

/**
 * Send a typed product event to PostHog. Uses the shared client; events queue
 * until `initPosthogBrowser` runs. Never throws — uncaught errors here would
 * break the page. Dispatched asynchronously to preserve fast INP.
 */
export function trackAnalyticsEvent(event: AnalyticsEvent): void {
  if (typeof window === "undefined") return;
  if (!isAnalyticsEnabled()) {
    debugLogAnalytics(
      "dropped (PostHog key missing from build):",
      event.name,
      event.properties,
    );
    return;
  }

  const isAdminPath = window.location.pathname.startsWith("/admin");
  const isAdminUser = window.localStorage.getItem("admin") === "true";
  if (isAdminPath || isAdminUser) {
    debugLogAnalytics("dropped (admin suppressed):", event.name, {
      isAdminPath,
      isAdminUser,
    });
    return;
  }

  debugLogAnalytics("capture:", event.name, event.properties);
  scheduleNonBlocking(() => {
    try {
      posthog.capture(event.name, event.properties as Record<string, unknown>);
      // Also track to Google Analytics if gtag is defined
      const gtag = (
        window as unknown as { gtag?: (...args: unknown[]) => void }
      ).gtag;
      if (typeof gtag === "function") {
        gtag("event", event.name, event.properties);
      }
    } catch (err) {
      debugLogAnalytics("capture threw:", event.name, err);
    }
  });
}

/**
 * Convenience helper to track when an advertisement is shown/loaded (impression).
 * Sends the `advert_impression` event to PostHog with link, page, and metadata.
 */
export function trackAdvertImpression(params: {
  link: string;
  page?: string;
  format?: "vertical" | "mobile";
  utmMedium?: string;
  utmSource?: string;
  utmCampaign?: string;
  creativeId?: string;
}): void {
  trackAnalyticsEvent({
    name: "advert_impression",
    properties: {
      link: params.link,
      page:
        params.page ||
        (typeof window !== "undefined" ? window.location.pathname : ""),
      format: params.format,
      utm_medium: params.utmMedium,
      utm_source: params.utmSource,
      utm_campaign: params.utmCampaign,
      creative_id: params.creativeId,
    },
  });
}

/**
 * Convenience helper to track when an advertisement is clicked.
 * Sends the `advert_clicked` event to PostHog with link, page, and optional metadata.
 */
export function trackAdvertClicked(params: {
  link: string;
  page?: string;
  format?: "vertical" | "mobile";
  utmMedium?: string;
  utmSource?: string;
  utmCampaign?: string;
  creativeId?: string;
}): void {
  trackAnalyticsEvent({
    name: "advert_clicked",
    properties: {
      link: params.link,
      page:
        params.page ||
        (typeof window !== "undefined" ? window.location.pathname : ""),
      format: params.format,
      utm_medium: params.utmMedium,
      utm_source: params.utmSource,
      utm_campaign: params.utmCampaign,
      creative_id: params.creativeId,
    },
  });
}

/**
 * Identify a user in PostHog when contact information is provided (e.g. on alert request).
 * Sets person properties so all subsequent and previous session events are attributed to this user.
 * Browser-only and admin-suppressed; never throws. Dispatched asynchronously to preserve fast INP.
 */
export function identifySignedInUser(profile: {
  sub?: string;
  email?: string;
  name?: string;
}): void {
  const distinctId = profile.sub?.trim();
  const email = profile.email?.trim().toLowerCase();
  if (!distinctId || !email) return;
  identifyUser(distinctId, {
    email,
    signed_in: "true",
    ...(profile.name?.trim() ? { name: profile.name.trim() } : {}),
  });
  setEmailPersonPropertiesForFlags(email);
}

/** Apply the chart-alert email to PostHog flag evaluation. */
export function setEmailPersonPropertiesForFlags(email?: string): void {
  const normalized = email?.trim().toLowerCase();
  if (!normalized || typeof window === "undefined" || !isAnalyticsEnabled()) {
    return;
  }
  try {
    posthog.setPersonPropertiesForFlags({ email: normalized });
    posthog.reloadFeatureFlags();
  } catch {
    /* ignore */
  }
}

export function resetAnalyticsIdentity(): void {
  if (typeof window === "undefined" || !isAnalyticsEnabled()) return;
  try {
    if (posthog.get_property("signed_in") === "true") posthog.reset();
  } catch {
    /* ignore */
  }
}

export function identifyUser(
  distinctId: string,
  properties?: Record<string, unknown>,
): void {
  if (typeof window === "undefined" || !isAnalyticsEnabled()) return;

  const isAdminPath = window.location.pathname.startsWith("/admin");
  const isAdminUser = window.localStorage.getItem("admin") === "true";
  if (isAdminPath || isAdminUser) return;

  const trimmedId = distinctId.trim();
  if (!trimmedId) return;

  scheduleNonBlocking(() => {
    try {
      posthog.identify(trimmedId, properties);
    } catch {
      /* ignore */
    }
  });
}

/**
 * Convenience helper to identify user from email and/or mobile.
 * Uses email (lowercase) if available, otherwise mobile as distinct_id.
 */
export function identifyFromContact(params: {
  email?: string;
  mobile?: string;
  name?: string;
}): void {
  const email = params.email?.trim().toLowerCase();
  const mobile = params.mobile?.trim();
  const distinctId = email || mobile;

  if (!distinctId) return;

  const personProperties: Record<string, unknown> = {};
  if (email) personProperties.email = email;
  if (mobile) {
    personProperties.phone = mobile;
    personProperties.mobile = mobile;
  }
  if (params.name?.trim()) {
    personProperties.name = params.name.trim();
  }

  try {
    if (
      posthog._isIdentified() &&
      posthog.get_property("signed_in") === "true"
    ) {
      posthog.setPersonProperties({
        ...(mobile ? { phone: mobile, mobile } : {}),
        ...(params.name?.trim() ? { name: params.name.trim() } : {}),
      });
      return;
    }
  } catch {
    /* fall through to contact identify */
  }

  identifyUser(distinctId, personProperties);
}

/**
 * Convenience helper to track an alert requested event to PostHog asynchronously.
 */
export function trackAlertRequested(params: {
  success: boolean;
  source:
    | "shortlink_subscribe"
    | "chart_times_cta"
    | "chart_times_row"
    | "gap_leg_modal"
    | "search_entire_journey"
    | "search_train_card_right"
    | "search_panel"
    | "live_scraper_cockpit"
    | "chart_alert_payment"
    | "v1_page";
  trainNumber: string;
  trainName?: string;
  fromCode: string;
  toCode: string;
  journeyDate: string;
  classCode?: string;
  email?: string;
  mobile?: string;
  hasEmail?: boolean;
  hasMobile?: boolean;
  sourcePage?: string;
  error?: string;
}): void {
  if (params.email || params.mobile) {
    identifyFromContact({
      email: params.email,
      mobile: params.mobile,
    });
  }

  trackAnalyticsEvent({
    name: "alert_requested",
    properties: {
      success: params.success,
      source: params.source,
      source_page:
        params.sourcePage ||
        (typeof window !== "undefined" ? window.location.pathname : undefined),
      train_number: params.trainNumber,
      train_name: params.trainName,
      from_code: params.fromCode,
      to_code: params.toCode,
      journey_date: params.journeyDate,
      class_code: params.classCode,
      has_email: params.hasEmail ?? Boolean(params.email),
      has_mobile: params.hasMobile ?? Boolean(params.mobile),
      error: params.error,
    },
  });
}

/**
 * Convenience helper to track a Tatkal alert requested event to PostHog asynchronously.
 */
export function trackTatkalAlertRequested(params: {
  success: boolean;
  category: "AC" | "NON_AC";
  source?:
    | "tatkal_planner"
    | "tatkal_planner_inline"
    | "tatkal_planner_modal"
    | "tatkal_banner";
  journeyDate: string;
  tatkalDate: string;
  tatkalTime: string;
  trainNumber?: string;
  trainName?: string;
  email?: string;
  mobile?: string;
  originOffsetDays?: number;
  error?: string;
}): void {
  if (params.email || params.mobile) {
    identifyFromContact({
      email: params.email,
      mobile: params.mobile,
    });
  }

  trackAnalyticsEvent({
    name: "tatkal_alert_requested",
    properties: {
      success: params.success,
      category: params.category,
      source: params.source || "tatkal_planner",
      journey_date: params.journeyDate,
      tatkal_date: params.tatkalDate,
      tatkal_time: params.tatkalTime,
      train_number: params.trainNumber,
      train_name: params.trainName,
      has_email: Boolean(params.email?.trim()),
      has_mobile: Boolean(params.mobile?.trim()),
      origin_offset_days: params.originOffsetDays ?? 0,
      error: params.error,
    },
  });
}

/** Context attached to a captured backend/API error. */
export type ApiExceptionContext = {
  method?: string;
  url?: string;
  status?: number;
  message?: string;
  responseMessage?: string;
};

/**
 * Report a backend/API failure to PostHog error tracking (`captureException`,
 * falling back to a `$exception` event on older clients). Browser-only and
 * admin-suppressed, like product events; never throws.
 */
export function captureApiException(
  error: unknown,
  context: ApiExceptionContext = {},
): void {
  if (typeof window === "undefined" || !isAnalyticsEnabled()) return;

  const isAdminPath = window.location.pathname.startsWith("/admin");
  const isAdminUser = window.localStorage.getItem("admin") === "true";
  if (isAdminPath || isAdminUser) return;

  try {
    const err =
      error instanceof Error
        ? error
        : new Error(
            context.responseMessage ||
              context.message ||
              `API error${context.status ? ` ${context.status}` : ""}`,
          );
    const properties: Record<string, unknown> = {
      source: "backend_api",
      api_method: context.method,
      api_url: context.url,
      api_status: context.status ?? 0,
      api_message: context.responseMessage || context.message,
      is_server_error: (context.status ?? 0) >= 500 || !context.status,
    };
    const ph = posthog as unknown as {
      captureException?: (e: unknown, p?: Record<string, unknown>) => void;
      capture: (name: string, p?: Record<string, unknown>) => void;
    };
    if (typeof ph.captureException === "function") {
      ph.captureException(err, properties);
    } else {
      ph.capture("$exception", {
        $exception_message: err.message,
        $exception_type: "ApiError",
        ...properties,
      });
    }
  } catch {
    /* ignore */
  }
}
