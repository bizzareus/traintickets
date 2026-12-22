import { ChartAlertPhoneCallGate } from './chart-alert-phone-call-gate';

describe('ChartAlertPhoneCallGate', () => {
  const posthog = {
    isFeatureFlagEnabled: jest.fn(),
  };
  const gate = new ChartAlertPhoneCallGate(posthog as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('denies a missing chart-alert email', async () => {
    await expect(gate.allowed()).resolves.toBe(false);
    await expect(gate.allowed('  ')).resolves.toBe(false);
    expect(posthog.isFeatureFlagEnabled).not.toHaveBeenCalled();
  });

  it('evaluates the flag with the submitted chart-alert email', async () => {
    posthog.isFeatureFlagEnabled.mockResolvedValue(true);

    await expect(gate.allowed('Me@KartikArora.in')).resolves.toBe(true);
    expect(posthog.isFeatureFlagEnabled).toHaveBeenCalledWith(
      'chart-alert-seats-found-calls',
      'me@kartikarora.in',
      { email: 'me@kartikarora.in' },
    );
  });

  it('fails closed when PostHog cannot evaluate the flag', async () => {
    posthog.isFeatureFlagEnabled.mockResolvedValue(null);
    await expect(gate.allowed('other@example.com')).resolves.toBe(false);
  });
});
