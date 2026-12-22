import { BadRequestException } from '@nestjs/common';
import { isValidIndianMobile } from '../common/validation.utils';

/** Consent is stored only with a callable Indian mobile. */
export function requirePhoneCallConsent(
  phoneCallConsent: boolean | undefined,
  mobile: string | undefined,
): boolean {
  if (!phoneCallConsent) return false;
  if (!isValidIndianMobile(mobile)) {
    throw new BadRequestException(
      'A valid 10-digit Indian mobile number is required to receive a phone call',
    );
  }
  return true;
}

export function journeyMonitorContactData(params: {
  journeyRequestId: string;
  email?: string | null;
  mobile?: string | null;
  phoneCallConsent?: boolean;
}) {
  const consent = Boolean(params.phoneCallConsent && params.mobile);
  return {
    journeyRequestId: params.journeyRequestId,
    email: params.email || null,
    mobile: params.mobile || null,
    phoneCallConsent: consent,
    phoneCallConsentAt: consent ? new Date() : null,
  };
}
