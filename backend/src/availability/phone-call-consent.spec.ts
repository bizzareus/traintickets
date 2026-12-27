import { BadRequestException } from '@nestjs/common';
import {
  journeyMonitorContactData,
  requirePhoneCallConsent,
} from './phone-call-consent';

describe('phone call consent', () => {
  it('rejects consent without a valid Indian mobile', () => {
    expect(() => requirePhoneCallConsent(true, undefined)).toThrow(
      BadRequestException,
    );
    expect(() => requirePhoneCallConsent(true, '12345')).toThrow(
      BadRequestException,
    );
  });

  it('stores consent only when a mobile is present', () => {
    expect(requirePhoneCallConsent(true, '9876543210')).toBe(true);
    expect(requirePhoneCallConsent(false, '9876543210')).toBe(false);
    expect(
      journeyMonitorContactData({
        journeyRequestId: 'jid-1',
        email: 'a@example.com',
        mobile: '919876543210',
        phoneCallConsent: true,
      }),
    ).toEqual(
      expect.objectContaining({
        phoneCallConsent: true,
        phoneCallConsentAt: expect.any(Date),
      }),
    );
    expect(
      journeyMonitorContactData({
        journeyRequestId: 'jid-1',
        email: 'a@example.com',
        phoneCallConsent: true,
      }).phoneCallConsent,
    ).toBe(false);
  });
});
