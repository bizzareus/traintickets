import { formatClock12h } from "@/lib/chartTimeDisplay";
import { isValidIndianMobile } from "@/lib/validation";

export const CHART_ALERT_SEATS_FOUND_CALLS_FLAG =
  "chart-alert-seats-found-calls";

export function chartAlertCallSignupFields(
  enabled: boolean,
  mobile: string,
  phoneCallConsent: boolean,
): { mobile?: string; phoneCallConsent: boolean } {
  if (!enabled) return { phoneCallConsent: false };
  const trimmed = mobile.trim();
  return {
    mobile: trimmed || undefined,
    phoneCallConsent,
  };
}

export function chartAlertCallConsentLabel(
  chartTimeLocal?: string | null,
): string {
  const time = chartTimeLocal?.trim();
  if (!time) return "Call me around chart preparation if seats are found";
  const display = /^\d{1,2}:\d{2}$/.test(time)
    ? `${formatClock12h(time)} IST`
    : time;
  return `Call me around chart preparation (${display}) if seats are found`;
}

export function chartAlertMobileConsentError(params: {
  mobile: string;
  phoneCallConsent: boolean;
}): string | null {
  const mobile = params.mobile.trim();
  if (params.phoneCallConsent && !mobile) {
    return "Please enter your mobile number to receive a phone call.";
  }
  if (mobile && !isValidIndianMobile(mobile)) {
    return "Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).";
  }
  return null;
}
