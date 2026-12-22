import { ConfigService } from '@nestjs/config';
import { Msg91Provider } from './msg91.provider';
import { WhatsAppProviderFactory } from './whatsapp.provider-factory';
import axios from 'axios';

jest.mock('axios', () => {
  const instance = {
    post: jest.fn(),
    get: jest.fn(),
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };
  return {
    __esModule: true,
    default: {
      ...instance,
      create: jest.fn(() => instance),
      isAxiosError: jest.fn((err: any) => Boolean(err?.isAxiosError)),
    },
    ...instance,
    create: jest.fn(() => instance),
    isAxiosError: jest.fn((err: any) => Boolean(err?.isAxiosError)),
  };
});
const mockedAxios = axios as unknown as jest.Mocked<typeof axios>;

function mockConfig(env: Record<string, string | undefined>): ConfigService {
  return {
    get: jest.fn((key: string) => env[key]),
  } as unknown as ConfigService;
}

describe('WhatsApp Providers & Factory (Strategy Pattern)', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Msg91Provider', () => {
    it('sends chart_alert_tickets_found template with 4 dashboard bodies', async () => {
      const config = mockConfig({
        MSG91_AUTH_KEY: 'msg91_secret',
        MSG91_INTEGRATED_NUMBER: '15554731911',
        MSG91_NAMESPACE: 'test-namespace',
      });
      const provider = new Msg91Provider(config);

      mockedAxios.post.mockResolvedValueOnce({ data: { type: 'success' } });

      const result = await provider.sendWhatsApp({
        mobile: '9876543210',
        text: 'Fallback text',
        templateName: 'chart_alert_tickets_found',
        parameters: [
          { name: 'train_line', value: '11039 Maharashtra Exp' },
          { name: 'route_date', value: 'PUNE → NGP\n12 Sep 2026' },
          { name: 'availability', value: 'Ticket 1 [2A] | AVL 3' },
          { name: 'booking', value: 'approx ₹770 Book on IRCTC' },
          { name: 'extra', value: 'dropped' },
        ],
      });

      expect(result).toBe(true);
      expect(mockedAxios.post.mock.calls.length).toBe(1);
      expect(mockedAxios.post.mock.calls[0][0]).toBe(
        'https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/',
      );
      expect(mockedAxios.post.mock.calls[0][2]).toMatchObject({
        headers: {
          'Content-Type': 'application/json',
          authkey: 'msg91_secret',
        },
      });
      expect(mockedAxios.post.mock.calls[0][1]).toEqual({
        integrated_number: '15554731911',
        content_type: 'template',
        payload: {
          messaging_product: 'whatsapp',
          type: 'template',
          template: {
            name: 'chart_alert_tickets_found',
            language: { code: 'en', policy: 'deterministic' },
            namespace: 'test-namespace',
            to_and_components: [
              {
                to: ['919876543210'],
                components: {
                  body_1: { type: 'text', value: '11039 Maharashtra Exp' },
                  body_2: { type: 'text', value: 'PUNE → NGP\n12 Sep 2026' },
                  body_3: { type: 'text', value: 'Ticket 1 [2A] | AVL 3' },
                  body_4: { type: 'text', value: 'approx ₹770 Book on IRCTC' },
                },
              },
            ],
          },
        },
      });
    });

    it('maps legacy uncovered-leg names to chart_alert_no_ticket_found with 5 bodies', async () => {
      const config = mockConfig({ MSG91_AUTH_KEY: 'msg91_secret' });
      const provider = new Msg91Provider(config);

      mockedAxios.post.mockResolvedValueOnce({ data: { type: 'success' } });

      const result = await provider.sendWhatsApp({
        mobile: '+91 9876543210',
        text: 'Fallback text',
        templateName: 'uncovered_leg__shortlink_alert',
        parameters: [
          { name: 'name', value: 'Passenger' },
          { name: 'train_number', value: '11039' },
        ],
      });

      expect(result).toBe(true);
      expect(mockedAxios.post.mock.calls[0][1]).toEqual({
        integrated_number: '15554731911',
        content_type: 'template',
        payload: {
          messaging_product: 'whatsapp',
          type: 'template',
          template: {
            name: 'chart_alert_no_ticket_found',
            language: { code: 'en', policy: 'deterministic' },
            namespace: '6d56ff76_c549_4ce8_a6b5_280c2377d64b',
            to_and_components: [
              {
                to: ['919876543210'],
                components: {
                  body_1: { type: 'text', value: 'Passenger' },
                  body_2: { type: 'text', value: '11039' },
                  body_3: { type: 'text', value: 'N/A' },
                  body_4: { type: 'text', value: 'N/A' },
                  body_5: { type: 'text', value: 'N/A' },
                },
              },
            ],
          },
        },
      });
    });

    it('sends chart_prepare template directly by dashboard name', async () => {
      const config = mockConfig({ MSG91_AUTH_KEY: 'msg91_secret' });
      const provider = new Msg91Provider(config);

      mockedAxios.post.mockResolvedValueOnce({ data: { type: 'success' } });

      const result = await provider.sendWhatsApp({
        mobile: '9876543210',
        text: 'Fallback text',
        templateName: 'chart_prepare',
        parameters: [
          { name: 'train_label', value: '11039 Maharashtra Exp' },
          { name: 'chart_time', value: 'Fri, Sep 12 at 10:19 AM' },
          { name: 'check_code', value: 'abc123' },
          { name: 'unsubscribe_code', value: 'def456' },
        ],
      });

      expect(result).toBe(true);
      expect(mockedAxios.post.mock.calls[0][1]).toMatchObject({
        payload: {
          template: {
            name: 'chart_prepare',
            to_and_components: [
              {
                components: {
                  body_1: { type: 'text', value: '11039 Maharashtra Exp' },
                  body_2: {
                    type: 'text',
                    value: 'Fri, Sep 12 at 10:19 AM',
                  },
                  body_3: { type: 'text', value: 'abc123' },
                  body_4: { type: 'text', value: 'def456' },
                },
              },
            ],
          },
        },
      });
    });

    it.each([
      ['tatkal_alert_confirmed', 6],
      ['chart_alert_confirmed', 5],
      ['check_failed_notice', 4],
      ['manual_booking_admin', 7],
      ['split_booking_confirmed', 7],
      ['split_booking_payment_received', 6],
      ['split_booking_cancellation_admin', 10],
    ])(
      'sends dashboard template %s with %i bodies',
      async (templateName, slots) => {
        const config = mockConfig({ MSG91_AUTH_KEY: 'msg91_secret' });
        const provider = new Msg91Provider(config);
        mockedAxios.post.mockResolvedValueOnce({ data: { type: 'success' } });

        const result = await provider.sendWhatsApp({
          mobile: '9876543210',
          text: 'Fallback text',
          templateName,
          parameters: Array.from({ length: slots }, (_, i) => ({
            name: `p${i + 1}`,
            value: `v${i + 1}`,
          })),
        });

        expect(result).toBe(true);
        const sentTemplate = mockedAxios.post.mock.calls[0][1].payload
          .template as {
          name: string;
          to_and_components: Array<{ components: Record<string, unknown> }>;
        };
        expect(sentTemplate.name).toBe(templateName);
        expect(
          Object.keys(sentTemplate.to_and_components[0].components),
        ).toHaveLength(slots);
      },
    );

    it('returns false without calling the API when MSG91_AUTH_KEY is missing', async () => {
      const config = mockConfig({});
      const provider = new Msg91Provider(config);

      const result = await provider.sendWhatsApp({
        mobile: '9876543210',
        text: 'Hello test',
        templateName: 'chart_prepare',
      });

      expect(result).toBe(false);
      expect(mockedAxios.post.mock.calls.length).toBe(0);
    });

    it('returns false when the MSG91 API call fails', async () => {
      const config = mockConfig({ MSG91_AUTH_KEY: 'msg91_secret' });
      const provider = new Msg91Provider(config);

      mockedAxios.post.mockRejectedValueOnce({
        isAxiosError: true,
        message: 'Request failed with status code 401',
        response: { status: 401, data: { message: 'Invalid authkey' } },
      });

      const result = await provider.sendWhatsApp({
        mobile: '9876543210',
        text: 'Hello test',
        templateName: 'chart_prepare',
      });

      expect(result).toBe(false);
    });
  });

  describe('WhatsAppProviderFactory Strategy Selection', () => {
    it('selects Msg91Provider strategy by default (WHATSAPP_PROVIDER unset)', async () => {
      const config = mockConfig({});
      const msg91 = new Msg91Provider(config);

      const msg91Spy = jest
        .spyOn(msg91, 'sendWhatsApp')
        .mockResolvedValue(true);

      const factory = new WhatsAppProviderFactory(config, msg91);

      expect(factory.providerName).toBe('msg91');

      await factory.sendWhatsApp({
        mobile: '9876543210',
        text: 'Test',
      });

      expect(msg91Spy).toHaveBeenCalledTimes(1);
    });

    it('selects the none strategy (no sends) when WHATSAPP_PROVIDER=none', async () => {
      const config = mockConfig({ WHATSAPP_PROVIDER: 'none' });
      const msg91 = new Msg91Provider(config);

      const msg91Spy = jest
        .spyOn(msg91, 'sendWhatsApp')
        .mockResolvedValue(true);

      const factory = new WhatsAppProviderFactory(config, msg91);

      expect(factory.providerName).toBe('none');

      await expect(
        factory.sendWhatsApp({ mobile: '9876543210', text: 'Test' }),
      ).resolves.toBe(false);

      expect(msg91Spy).not.toHaveBeenCalled();
    });
  });
});
