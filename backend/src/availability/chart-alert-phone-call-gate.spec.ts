import { ChartAlertPhoneCallGate } from './chart-alert-phone-call-gate';
import type { Request } from 'express';

describe('ChartAlertPhoneCallGate', () => {
  const auth0 = {
    verifyAccessToken: jest.fn(),
    fetchUserProfile: jest.fn(),
  };
  const posthog = {
    isFeatureFlagEnabled: jest.fn(),
  };
  const gate = new ChartAlertPhoneCallGate(auth0 as never, posthog as never);

  const req = (authorization?: string) =>
    ({ headers: authorization ? { authorization } : {} }) as Request;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('denies unsigned-in and invalid tokens', async () => {
    await expect(gate.allowed()).resolves.toBe(false);
    await expect(gate.allowed(req())).resolves.toBe(false);
    auth0.verifyAccessToken.mockResolvedValue(null);
    await expect(gate.allowed(req('Bearer bad'))).resolves.toBe(false);
    expect(posthog.isFeatureFlagEnabled).not.toHaveBeenCalled();
  });

  it('evaluates the flag with the verified Auth0 email', async () => {
    auth0.verifyAccessToken.mockResolvedValue({
      sub: 'auth0|kartik',
      email: 'Me@KartikArora.in',
      phoneNumber: null,
    });
    posthog.isFeatureFlagEnabled.mockResolvedValue(true);

    await expect(gate.allowed(req('Bearer good'))).resolves.toBe(true);
    expect(auth0.fetchUserProfile).not.toHaveBeenCalled();
    expect(posthog.isFeatureFlagEnabled).toHaveBeenCalledWith(
      'chart-alert-seats-found-calls',
      'auth0|kartik',
      { email: 'me@kartikarora.in', signed_in: 'true' },
    );
  });

  it('loads email from userinfo when the access token omits it', async () => {
    auth0.verifyAccessToken.mockResolvedValue({
      sub: 'auth0|kartik',
      email: null,
      phoneNumber: null,
    });
    auth0.fetchUserProfile.mockResolvedValue({
      sub: 'auth0|kartik',
      email: 'me@kartikarora.in',
      phoneNumber: null,
    });
    posthog.isFeatureFlagEnabled.mockResolvedValue(false);

    await expect(gate.allowed(req('Bearer good'))).resolves.toBe(false);
  });

  it('fails closed when PostHog cannot evaluate the flag', async () => {
    auth0.verifyAccessToken.mockResolvedValue({
      sub: 'auth0|other',
      email: 'other@example.com',
      phoneNumber: null,
    });
    posthog.isFeatureFlagEnabled.mockResolvedValue(null);
    await expect(gate.allowed(req('Bearer good'))).resolves.toBe(false);
  });
});
