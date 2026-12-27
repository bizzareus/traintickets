import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHART_ALERT_CALL_CONSENT_LABEL,
  CHART_ALERT_CALL_FROM_NUMBER,
  chartAlertCallFromNumberNotice,
  chartAlertCallSignupFields,
  chartAlertMobileConsentError,
} from "./chart-alert-call-consent";

test("consent copy asks for a seats-available phone call", () => {
  assert.equal(
    CHART_ALERT_CALL_CONSENT_LABEL,
    "Receive a phone call when seats are available",
  );
  assert.equal(
    chartAlertCallFromNumberNotice(),
    `Please save this number ${CHART_ALERT_CALL_FROM_NUMBER} from where you will get a call, otherwise it will be marked as a SPAM call.`,
  );
});

test("consent requires a valid Indian mobile", () => {
  assert.equal(
    chartAlertMobileConsentError({ mobile: "", phoneCallConsent: true }),
    "Please enter your mobile number to receive a phone call.",
  );
  assert.match(
    chartAlertMobileConsentError({
      mobile: "12345",
      phoneCallConsent: true,
    }) ?? "",
    /valid 10-digit Indian mobile/,
  );
  assert.equal(
    chartAlertMobileConsentError({
      mobile: "9876543210",
      phoneCallConsent: true,
    }),
    null,
  );
  assert.equal(
    chartAlertMobileConsentError({ mobile: "", phoneCallConsent: false }),
    null,
  );
});

test("signup fields omit call consent unless the rollout is enabled", () => {
  assert.deepEqual(chartAlertCallSignupFields(false, "9876543210", true), {
    phoneCallConsent: false,
  });
  assert.deepEqual(chartAlertCallSignupFields(true, "9876543210", true), {
    mobile: "9876543210",
    phoneCallConsent: true,
  });
});
