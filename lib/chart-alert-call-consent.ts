import { isValidIndianMobile } from "@/lib/validation";

export const CHART_ALERT_SEATS_FOUND_CALLS_FLAG =
  "chart-alert-seats-found-calls";

/** Public caller ID used for seats-found phone alerts. */
export const CHART_ALERT_CALL_FROM_NUMBER = "+918064276144";

export const CHART_ALERT_CALL_CONSENT_LABEL =
  "Receive a phone call when seats are available";

export const CHART_ALERT_CALL_FROM_NUMBER_NOTICE_BEFORE =
  "Please save this number ";
export const CHART_ALERT_CALL_FROM_NUMBER_NOTICE_AFTER =
  " from where you will get a call, otherwise it will be marked as a SPAM call.";

export function chartAlertCallFromNumberNotice(): string {
  return `${CHART_ALERT_CALL_FROM_NUMBER_NOTICE_BEFORE}${CHART_ALERT_CALL_FROM_NUMBER}${CHART_ALERT_CALL_FROM_NUMBER_NOTICE_AFTER}`;
}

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
