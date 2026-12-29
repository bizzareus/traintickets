import { ConfigService } from '@nestjs/config';
import { BolnaCallService } from './bolna-call.service';
import {
  DEFAULT_BOLNA_AGENT_ID,
  DEFAULT_BOLNA_FROM_PHONE,
} from './bolna-call.helpers';

describe('BolnaCallService', () => {
  const userData = {
    user_name: 'Asha',
    available_seats: '4 Seats',
    train_name: 'Rajdhani',
    train_number: '12301',
    journey_date: 'Thu, 24th December',
    boarding_station: 'New Delhi',
    destination_station: 'Howrah',
    travel_class: '3A',
    chart_label: 'first chart',
    coach_details: 'B1 berth 21 lower',
    berth_count: '4 Seats',
  };

  const mockPost = jest.fn<
    Promise<{ data: { execution_id?: string; status?: string } }>,
    [string, Record<string, unknown>, { headers: { Authorization: string } }]
  >();

  function service(env: Record<string, string | undefined> = {}) {
    const svc = new BolnaCallService({
      get: (key: string) => env[key],
    } as unknown as ConfigService);
    Reflect.set(svc, 'http', { post: mockPost });
    return svc;
  }

  beforeEach(() => {
    mockPost.mockReset();
  });

  it('POSTs an E.164 call with the default agent and from-number', async () => {
    mockPost.mockResolvedValue({ data: { execution_id: 'exec-1' } });
    await expect(
      service({ BOLNA_API_KEY: 'bolna-key' }).placeCall({
        recipientPhone: '9876543210',
        userData,
      }),
    ).resolves.toEqual({ queued: true, executionId: 'exec-1' });
    expect(mockPost).toHaveBeenCalledWith(
      'https://api.bolna.ai/call',
      {
        agent_id: DEFAULT_BOLNA_AGENT_ID,
        recipient_phone_number: '+919876543210',
        from_phone_number: DEFAULT_BOLNA_FROM_PHONE,
        user_data: userData,
        retry_config: {
          enabled: true,
          max_retries: 1,
          retry_on_statuses: ['no-answer', 'busy', 'failed'],
          retry_on_voicemail: false,
          retry_intervals_minutes: [15],
          prioritize_retries: true,
        },
      },
      {
        headers: {
          Authorization: 'Bearer bolna-key',
          'Content-Type': 'application/json',
        },
      },
    );
  });

  it('falls back to CALL_API_KEY and env overrides', async () => {
    mockPost.mockResolvedValue({ data: { execution_id: 'exec-2' } });
    await service({
      CALL_API_KEY: 'call-key',
      BOLNA_AGENT_ID: 'agent-override',
      BOLNA_FROM_PHONE_NUMBER: '+911111111111',
    }).placeCall({ recipientPhone: '+91 9876543210', userData });
    expect(mockPost.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        agent_id: 'agent-override',
        from_phone_number: '+911111111111',
        recipient_phone_number: '+919876543210',
      }),
    );
    expect(mockPost.mock.calls[0][2].headers.Authorization).toBe(
      'Bearer call-key',
    );
  });

  it('does not place a call without an API key', async () => {
    await expect(
      service().placeCall({ recipientPhone: '9876543210', userData }),
    ).resolves.toEqual({ queued: false });
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('treats a response without execution_id as a failed queue', async () => {
    mockPost.mockResolvedValue({ data: { status: 'ok' } });
    await expect(
      service({ BOLNA_API_KEY: 'bolna-key' }).placeCall({
        recipientPhone: '9876543210',
        userData,
      }),
    ).resolves.toEqual({ queued: false });
  });
});
