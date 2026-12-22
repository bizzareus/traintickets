import { ConfigService } from '@nestjs/config';
import { NotificationService } from './notification.service';
import { NotificationDeduplicationService } from './notification-deduplication.service';
import type { StationCacheService } from '../cache/station-cache.service';
import type { Service2CheckResult } from '../service2/service2.service';
import type { ShortLinkService } from '../short-link/short-link.service';

function mockStationCache(): StationCacheService {
  return {
    namesForCodes: jest.fn().mockResolvedValue(new Map<string, string>()),
    search: jest.fn().mockResolvedValue([]),
    upsertMany: jest.fn().mockResolvedValue(undefined),
  } as unknown as StationCacheService;
}

function mockConfig(overrides?: { resendKey?: string }): ConfigService {
  return {
    get: jest.fn((k: string) => {
      if (k === 'RESEND_API_KEY') return overrides?.resendKey ?? 'rk_test';
      if (k === 'MONITORING_ADMIN_EMAIL') return '';
      return undefined;
    }),
  } as unknown as ConfigService;
}

describe('NotificationService', () => {
  it('sends a concise automatic-refund email without claiming delivery', async () => {
    const service = new NotificationService(mockConfig(), mockStationCache());
    const sendEmail = jest.spyOn(service, 'sendEmail').mockResolvedValue(true);
    await expect(
      service.sendAutomaticDeliveryFailureRefundEmail({
        email: 'passenger@example.com',
        trainNumber: '12665',
        journeyDate: '2026-09-29',
        amount: 10,
        refundId: 'refund-1',
      }),
    ).resolves.toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(
      'passenger@example.com',
      'Automatic refund issued - Train 12665',
      expect.stringContaining(
        'Due to a railway systems error, we could not process your chart alert',
      ),
    );
    expect(sendEmail.mock.calls[0][2]).toContain('automatically refunded ₹10');
    expect(sendEmail.mock.calls[0][2]).toContain('Refund ID: refund-1');
  });

  describe('provider acceptance', () => {
    it.each([
      {
        data: null,
        error: { message: 'Rate limited', name: 'rate_limit_exceeded' },
      },
      { data: null, error: null },
    ])(
      'does not mark a Resend rejection/missing message ID as sent: %j',
      async (response) => {
        const svc = new NotificationService(mockConfig(), mockStationCache());
        Reflect.set(svc, 'resend', {
          emails: { send: jest.fn().mockResolvedValue(response) },
        });
        const failureReport = jest
          .spyOn(svc, 'sendAlertFailureReport')
          .mockResolvedValue(true);
        await expect(
          svc.sendEmail('test@example.com', 'test', '<p>test</p>'),
        ).resolves.toBe(false);
        expect(failureReport).toHaveBeenCalledTimes(1);
      },
    );

    it('marks an email accepted only when Resend returns a message ID', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      Reflect.set(svc, 'resend', {
        emails: {
          send: jest
            .fn()
            .mockResolvedValue({ data: { id: 'resend-message' }, error: null }),
        },
      });
      const failure = jest
        .spyOn(svc, 'sendAlertFailureReport')
        .mockResolvedValue(true);
      await expect(
        svc.sendEmail('test@example.com', 'test', '<p>test</p>'),
      ).resolves.toBe(true);
      expect(failure).not.toHaveBeenCalled();
    });
  });

  const task = {
    trainNumber: '12951',
    trainName: 'Test Express',
    fromStationCode: 'NDLS',
    toStationCode: 'BCT',
    journeyDate: new Date('2026-04-03T00:00:00.000Z'),
    classCode: '3A',
  };

  const successEmptyPlan: Service2CheckResult = {
    status: 'success',
    vacantBerth: { vbd: [], error: null },
    bookingPlan: [{}, {}],
  };

  const successWithTickets: Service2CheckResult = {
    status: 'success',
    vacantBerth: { vbd: [], error: null },
    bookingPlan: [{ instruction: 'NDLS - BCT - 3A', approx_price: 1200 }],
    trainSchedule: {
      trainNumber: '12951',
      trainName: 'Test Express',
      stationFrom: 'NDLS',
      stationTo: 'BCT',
      stationList: [
        {
          stationCode: 'NDLS',
          stationName: 'New Delhi',
          departureTime: '0915',
        },
        {
          stationCode: 'BCT',
          stationName: 'Mumbai Central',
          arrivalTime: '2015',
        },
      ],
    },
  };

  it.each([
    [1, '2026-09-28T13:38:00Z', '7:08 PM', '1st'],
    [2, '2026-09-29T00:05:00Z', '5:35 AM', '2nd'],
  ] as const)(
    'uses saved chart %s time and number despite changed cache data',
    async (chartNumber, chartAt, clock, label) => {
      const cache = {
        getChartMetaForTrainStation: jest.fn().mockResolvedValue({
          chartOne: { time: '13:41', dayOffset: 0 },
          chartTwo: { time: '23:10', dayOffset: 0 },
        }),
      };
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        cache as never,
      );
      const email = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const whatsapp = jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);
      await svc.notifyUser({
        email: 'test@example.com',
        mobile: '919999999999',
        task: {
          ...task,
          chartAt: new Date(chartAt),
          chartNumber,
          trainStartDate: new Date('2026-09-28'),
        },
        result: successWithTickets,
      });
      expect(whatsapp.mock.calls[0][1]).toContain(`${label} Chart Alert`);
      expect(whatsapp.mock.calls[0][1]).toContain(`prepared at ${clock}`);
      expect(email.mock.calls[0][2]).toContain(`${clock} IST`);
      expect(cache.getChartMetaForTrainStation).not.toHaveBeenCalled();
    },
  );

  it('does not invent a first-chart label for legacy tasks with no saved chart number', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const send = jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);
    await svc.notifyUser({
      mobile: '919999999999',
      task: { ...task, chartAt: new Date('2026-09-29T00:05:00Z') },
      result: successWithTickets,
    });
    expect(send.mock.calls[0][1]).toContain('🔔 Chart Alert:');
    expect(send.mock.calls[0][1]).not.toContain('1st Chart');
    expect(send.mock.calls[0][1]).not.toContain('2nd Chart');
  });

  it('reports a failed check honestly rather than announcing no seats', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const email = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    const whatsapp = jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);
    const out = await svc.notifyCheckFailed({
      email: 'test@example.com',
      mobile: '919999999999',
      task: { ...task, chartAt: new Date('2026-09-29T00:05:00Z') },
    });
    expect(out).toEqual({ emailSent: true, whatsappSent: true });
    expect(email.mock.calls[0][2]).toContain(
      'Seat availability is unconfirmed',
    );
    expect(whatsapp.mock.calls[0][1]).toContain('5:35 AM IST');
    expect(whatsapp.mock.calls[0][1]).not.toContain('No Tickets Found');
  });

  it('sends "No Tickets Found" email and WhatsApp when status is success but no bookable plan', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    const out = await svc.notifyUser({
      email: 'a@example.com',
      mobile: '919999999999',
      task,
      result: successEmptyPlan,
    });

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    expect(out).toEqual({ emailSent: true, whatsappSent: true });

    const [, subject, html] = sendEmail.mock.calls[0];
    expect(subject).toContain('No Tickets Found');
    expect(html).toContain('No Tickets Found');
    expect(html).toContain(
      'Look for alternate trains available for your journey:',
    );
    expect(html).toContain('Find Alternate Trains');

    const [, whatsAppText] = sendWhatsApp.mock.calls[0];
    expect(whatsAppText).toContain('No Tickets Found from');
    expect(whatsAppText).toContain(
      'Look for other trains which have confirmed tickets -',
    );
    expect(whatsAppText).not.toContain('Unsubscribe:');
    expect(whatsAppText).not.toContain('Claim Refund');
  });

  it('does not append a Claim Refund link to WhatsApp notification even when isPaid is true', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    await svc.notifyUser({
      email: undefined,
      mobile: '919876543210',
      task,
      result: successEmptyPlan,
      isPaid: true,
    });

    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    const [, whatsAppText] = sendWhatsApp.mock.calls[0];
    expect(whatsAppText).not.toContain('Claim Refund');
    expect(whatsAppText).not.toContain('/refund');
    expect(whatsAppText).not.toContain('Unsubscribe:');
  });

  it('sends email with readable journey date, schedule times, and availability count in HTML', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(false);

    const resultWithAvailability: Service2CheckResult = {
      ...successWithTickets,
      bookingPlan: [
        {
          instruction: 'NDLS - BCT - 3A',
          approx_price: 1200,
          availability: 'AVAILABLE 24',
        },
      ],
    };

    await svc.notifyUser({
      email: 'user@example.com',
      mobile: undefined,
      task,
      result: resultWithAvailability,
    });

    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, subject, html] = sendEmail.mock.calls[0];
    expect(subject).toContain('Fri, 3rd April');
    expect(html).toContain('Fri, 3rd April');
    expect(html).toContain('New Delhi (09:15) → Mumbai Central (20:15)');
    expect(html).toContain(
      'NDLS - New Delhi (09:15) → BCT - Mumbai Central (20:15)',
    );
    expect(html).toContain('AVAILABLE 24');
    expect(html).toContain('approx');
    expect(html).toContain('₹1,200');
    expect(html).not.toContain('Book quickly — seats can sell out fast.');
    expect(html).toContain('>Book</a>');
  });

  it('correctly extracts journey leg coverage for partial journeys', () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const stationScheduleList = [
      { stationCode: 'PUNE', stationName: 'Pune Jn' },
      { stationCode: 'CCH', stationName: 'Chinchvad' },
      { stationCode: 'CSMT', stationName: 'C Shivaji Mah T' },
    ];
    const plan = [{ instruction: 'PUNE - CCH - CC', approx_price: 270 }];

    const coverage = svc.extractJourneyLegCoverage({
      fromStationCode: 'PUNE',
      toStationCode: 'CSMT',
      plan,
      stationScheduleList,
    });

    expect(coverage).toEqual([
      {
        type: 'ticket',
        ticketIndex: 1,
        instruction: 'PUNE - CCH - CC',
        approxPrice: 270,
        fromCode: 'PUNE',
        toCode: 'CCH',
      },
      {
        type: 'no_ticket',
        fromCode: 'CCH',
        toCode: 'CSMT',
      },
    ]);
  });

  it('formats WhatsApp message with "No tickets available" and chart opening time for missing leg', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    const partialResult: Service2CheckResult = {
      status: 'success',
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [
        {
          instruction: 'PUNE - CCH - CC',
          approx_price: 270,
          availability: 'CURR_AVL 26',
        },
        {},
      ],
      totalPrice: 270,
      chartPreparationDetails: {
        chartingStationCode: 'PUNE',
        firstChartCreationTime: '05:50',
        storedInDb: true,
      },
      trainSchedule: {
        trainNumber: '11010',
        trainName: 'Sinhagad Exp',
        stationFrom: 'PUNE',
        stationTo: 'CSMT',
        stationList: [
          {
            stationCode: 'PUNE',
            stationName: 'Pune Jn',
            departureTime: '0605',
          },
          { stationCode: 'CCH', stationName: 'Chinchvad', arrivalTime: '0634' },
          {
            stationCode: 'CSMT',
            stationName: 'C Shivaji Mah T',
            arrivalTime: '0955',
          },
        ],
      },
    };

    await svc.notifyUser({
      mobile: '919876543210',
      task: {
        trainNumber: '11010',
        trainName: 'Sinhagad Exp',
        fromStationCode: 'PUNE',
        toStationCode: 'CSMT',
        journeyDate: new Date('2026-08-10T00:00:00.000Z'),
      },
      result: partialResult,
    });

    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    const [, text] = sendWhatsApp.mock.calls[0];

    expect(text).toContain(
      '🔔 1st Chart Alert: 11010 Sinhagad Exp prepared at 5:50 AM',
    );
    expect(text).toContain('Route: PUNE → CSMT | Date: Mon, 10 Aug');
    expect(text).toContain(
      '🟢 Leg 1: PUNE → CCH (26 Seats in CC) Price: ~₹270 🔗 Book Now:',
    );
    expect(text).toContain(
      'https://www.irctc.co.in/nget/redirect?from=PUNE&to=CCH&trainNo=11010&class=CC&page=train-chart',
    );
    expect(text).toContain('🔴 Leg 2: CCH → CSMT (No Seats)');
    expect(text).toContain(
      '🚄 Track live seat updates anytime on LastBerth.com!',
    );
    expect(text).not.toContain('Total approx. fare');
  });

  it('uses the uncovered leg boarding date in its alert short link', async () => {
    const createAlertShortLink = jest
      .fn()
      .mockResolvedValue('https://lastberth.com/s/next-day');
    const shortLinkService = {
      createSearchShortLink: jest
        .fn()
        .mockResolvedValue('https://lastberth.com/s/search'),
      createAlertShortLink,
    } as unknown as ShortLinkService;
    const svc = new NotificationService(
      mockConfig(),
      mockStationCache(),
      undefined,
      shortLinkService,
    );
    jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);

    await svc.notifyUser({
      mobile: '919500420793',
      task: {
        trainNumber: '11014',
        trainName: 'Cbe Ltt Exp',
        fromStationCode: 'SA',
        toStationCode: 'LTT',
        journeyDate: new Date('2026-09-25T00:00:00.000Z'),
      },
      result: {
        status: 'success',
        vacantBerth: { vbd: [], error: null },
        bookingPlan: [
          {
            instruction: 'SA - PUNE - 3A',
            approx_price: 1475,
            availability: 'AVAILABLE 1',
          },
          {},
        ],
        trainSchedule: {
          trainNumber: '11014',
          trainName: 'Cbe Ltt Exp',
          stationFrom: 'CBE',
          stationTo: 'LTT',
          stationList: [
            { stationCode: 'SA', stationName: 'Salem Jn', dayCount: 2 },
            { stationCode: 'PUNE', stationName: 'Pune Jn', dayCount: 3 },
            {
              stationCode: 'LTT',
              stationName: 'Lokmanya Tilak T',
              dayCount: 3,
            },
          ],
        },
      },
    });

    expect(createAlertShortLink).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStationCode: 'PUNE',
        toStationCode: 'LTT',
        journeyDate: '2026-09-26',
      }),
    );
  });

  it('omits chart open time label when no chart preparation info is available', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    const partialResultNoChartInfo = {
      status: 'success' as const,
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [
        {
          instruction: 'PUNE - CCH - CC',
          approx_price: 0,
          availability: 'CURR_AVL 26',
        },
      ],
      structuredSeats: [
        {
          from: 'PUNE',
          to: 'CCH',
          class: 'CC',
          coach: 'C1',
          berth: '12',
          seat: '12',
        },
      ],
      trainSchedule: {
        trainNumber: '11010',
        trainName: 'Sinhagad Exp',
        stationList: [
          { stationCode: 'PUNE', stationName: 'Pune Jn', arrivalTime: '0605' },
          { stationCode: 'CCH', stationName: 'Chinchvad', arrivalTime: '0634' },
          {
            stationCode: 'CSMT',
            stationName: 'C Shivaji Mah T',
            arrivalTime: '0955',
          },
        ],
      },
    };

    await svc.notifyUser({
      email: 'user@example.com',
      mobile: '919876543210',
      task: {
        trainNumber: '11010',
        trainName: 'Sinhagad Exp',
        fromStationCode: 'PUNE',
        toStationCode: 'CSMT',
        journeyDate: new Date('2026-08-10T00:00:00.000Z'),
      },
      result: partialResultNoChartInfo,
    });

    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, , emailHtml] = sendEmail.mock.calls[0];
    expect(emailHtml).not.toContain(
      'New tickets open around chart preparation time',
    );
    expect(emailHtml).toContain(
      'No tickets available | Buy ticket from TTE in train',
    );

    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    const [, whatsappText] = sendWhatsApp.mock.calls[0];
    expect(whatsappText).not.toContain(
      'New tickets open around chart preparation time',
    );
  });

  it('includes one-line chart preparation trigger message in email and whatsapp when chartPreparationDetails is present', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    const resultWithChartPrep: Service2CheckResult = {
      ...successWithTickets,
      chartPreparationDetails: {
        chartingStationCode: 'SPN',
        firstChartCreationTime: '03:43',
        storedInDb: true,
      },
      trainSchedule: {
        trainNumber: '12237',
        trainName: 'Begumpura Exp',
        stationFrom: 'SPN',
        stationTo: 'JAT',
        stationList: [
          {
            stationCode: 'SPN',
            stationName: 'Shahjehanpur',
            departureTime: '0343',
          },
          {
            stationCode: 'JAT',
            stationName: 'Jammu Tawi',
            arrivalTime: '1500',
          },
        ],
      },
    };

    await svc.notifyUser({
      email: 'user@example.com',
      mobile: '919876543210',
      task: {
        trainNumber: '12237',
        trainName: 'Begumpura Exp',
        fromStationCode: 'SPN',
        toStationCode: 'JAT',
        journeyDate: new Date('2026-08-30T00:00:00.000Z'),
      },
      result: resultWithChartPrep,
    });

    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, , emailHtml] = sendEmail.mock.calls[0];
    expect(emailHtml).toContain('Chart was prepared for Shahjehanpur on');
    expect(emailHtml).toContain('and we found some tickets.');

    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    const [, whatsappText] = sendWhatsApp.mock.calls[0];
    expect(whatsappText).toContain(
      '🔔 1st Chart Alert: 12237 Begumpura Exp prepared at 3:43 AM',
    );
    expect(whatsappText).toContain('Route: SPN → JAT | Date: Sun, 30 Aug');
  });

  it('triggers sendAlertFailureReport to me@kartikarora.in when Email sending fails, but not for WhatsApp failures', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const failureReportSpy = jest
      .spyOn(svc, 'sendAlertFailureReport')
      .mockResolvedValue(true);
    jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(false);
    jest.spyOn(svc, 'sendEmail').mockResolvedValue(false);

    const out = await svc.notifyUser({
      email: 'user@example.com',
      mobile: '919876543210',
      task,
      result: successWithTickets,
    });

    expect(out).toEqual({ emailSent: false, whatsappSent: false });
    expect(failureReportSpy).toHaveBeenCalled();
    const calls = failureReportSpy.mock.calls;
    expect(calls.some(([arg]) => arg.alertType.includes('WhatsApp'))).toBe(
      false,
    );
    expect(calls.some(([arg]) => arg.alertType.includes('Email'))).toBe(true);
  });

  it('suppresses notification when isFollowUpLeg is true and no tickets are found', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendWhatsApp = jest.spyOn(svc, 'sendWhatsApp');
    const sendEmail = jest.spyOn(svc, 'sendEmail');

    const noTicketsResult: Service2CheckResult = {
      status: 'success',
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [],
      trainSchedule: {
        trainNumber: '22603',
        trainName: 'Kgp Vm Sf Exp',
        stationFrom: 'BLS',
        stationTo: 'BBS',
        stationList: [],
      },
    };

    const out = await svc.notifyUser({
      email: 'user@example.com',
      mobile: '919876543210',
      task: {
        trainNumber: '22603',
        trainName: 'Kgp Vm Sf Exp',
        fromStationCode: 'BLS',
        toStationCode: 'BBS',
        journeyDate: new Date('2026-08-20T00:00:00.000Z'),
      },
      result: noTicketsResult,
      isFollowUpLeg: true,
    });

    expect(out).toEqual({
      emailSent: false,
      whatsappSent: false,
      emailSuppressed: true,
      whatsappSuppressed: true,
    });
    expect(sendWhatsApp).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('suppresses notification when isFollowUpLeg is true even when tickets are found', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    const followUpResult: Service2CheckResult = {
      status: 'success',
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [
        {
          instruction: 'BAM - VZM - SL',
          approx_price: 205,
          availability: 'CURR_AVL 12',
        },
      ],
      trainSchedule: {
        trainNumber: '22603',
        trainName: 'Kgp Vm Sf Exp',
        stationFrom: 'BAM',
        stationTo: 'RJY',
        stationList: [
          { stationCode: 'BAM', stationName: 'Brahmapur' },
          { stationCode: 'VZM', stationName: 'Vizianagram Jn' },
          { stationCode: 'RJY', stationName: 'Rajahmundry' },
        ],
      },
    };

    const out = await svc.notifyUser({
      mobile: '919876543210',
      task: {
        trainNumber: '22603',
        trainName: 'Kgp Vm Sf Exp',
        fromStationCode: 'BAM',
        toStationCode: 'RJY',
        journeyDate: new Date('2026-08-20T00:00:00.000Z'),
      },
      result: followUpResult,
      isFollowUpLeg: true,
    });

    expect(out).toEqual({
      emailSent: false,
      whatsappSent: false,
      emailSuppressed: true,
      whatsappSuppressed: true,
    });
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });

  it('safely handles empty objects in bookingPlan without crashing (JBP -> BGP regression test)', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);

    const sparsePlanResult: Service2CheckResult = {
      status: 'success',
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [
        {} as any,
        {} as any,
        { instruction: 'PNBE - BKP - SL', approx_price: 180 },
        {} as any,
        { instruction: 'KIUL - BGP - SL', approx_price: 180 },
      ],
      trainSchedule: {
        trainNumber: '12336',
        trainName: 'Ltt Bhagalpur Ex',
        stationFrom: 'JBP',
        stationTo: 'BGP',
        stationList: [
          { stationCode: 'JBP', stationName: 'Jabalpur' },
          { stationCode: 'PNBE', stationName: 'Patna Jn' },
          { stationCode: 'BKP', stationName: 'Bakhtiyarpur Jn' },
          { stationCode: 'KIUL', stationName: 'Kiul Jn' },
          { stationCode: 'BGP', stationName: 'Bhagalpur' },
        ],
      },
    };

    const out = await svc.notifyUser({
      email: 'ps7718686@gmail.com',
      mobile: '918603563700',
      task: {
        trainNumber: '12336',
        trainName: 'Ltt Bhagalpur Ex',
        fromStationCode: 'JBP',
        toStationCode: 'BGP',
        journeyDate: new Date('2026-08-25T00:00:00.000Z'),
      },
      result: sparsePlanResult,
    });

    expect(out).toEqual({ emailSent: true, whatsappSent: true });
    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, whatsAppText] = sendWhatsApp.mock.calls[0];
    expect(whatsAppText).toContain('🟢 Leg 2: PNBE → BKP');
    expect(whatsAppText).toContain('🟢 Leg 4: KIUL → BGP');
  });

  it('renders partial journey notice and TTE ticket message in email when journey is partially covered', async () => {
    const svc = new NotificationService(mockConfig(), mockStationCache());
    jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);

    const partialPlanResult: Service2CheckResult = {
      status: 'success',
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [
        { instruction: 'PNBE - BKP - SL', approx_price: 180 },
        { instruction: 'KIUL - BGP - SL', approx_price: 180 },
      ],
      trainSchedule: {
        trainNumber: '12336',
        trainName: 'Ltt Bhagalpur Ex',
        stationFrom: 'JBP',
        stationTo: 'BGP',
        stationList: [
          { stationCode: 'JBP', stationName: 'Jabalpur' },
          { stationCode: 'PNBE', stationName: 'Patna Jn' },
          { stationCode: 'BKP', stationName: 'Bakhtiyarpur Jn' },
          { stationCode: 'KIUL', stationName: 'Kiul Jn' },
          { stationCode: 'BGP', stationName: 'Bhagalpur' },
        ],
      },
    };

    const out = await svc.notifyUser({
      email: 'ps7718686@gmail.com',
      mobile: '918603563700',
      task: {
        trainNumber: '12336',
        trainName: 'Ltt Bhagalpur Ex',
        fromStationCode: 'JBP',
        toStationCode: 'BGP',
        journeyDate: new Date('2026-08-25T00:00:00.000Z'),
      },
      result: partialPlanResult,
    });

    expect(out).toEqual({ emailSent: true, whatsappSent: true });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, , html] = sendEmail.mock.calls[0];
    expect(html).toContain(
      'No tickets available | Buy ticket from TTE in train',
    );
    expect(html).toContain(
      'You can purchase multiple tickets and for journey ticket not available you can buy it on board from TTE based on realtime availability in the train',
    );
  });

  it('includes boarding/destination times and chart released status per split-ticket section in email', async () => {
    const chartTimeService = {
      getChartMetaForTrainStation: jest
        .fn()
        .mockImplementation((_trainNo: string, stationCode: string) => {
          if (stationCode === 'MTJ') {
            return Promise.resolve({
              chartOne: { time: '17:35', dayOffset: 0 },
              chartTwo: { time: '23:55', dayOffset: 999 }, // far-future 2nd chart
            });
          }
          return Promise.resolve(null);
        }),
    };
    const trainCompositionService = {
      fetchSourceStationChartMeta: jest.fn().mockResolvedValue(null),
    };
    const svc = new NotificationService(
      mockConfig(),
      mockStationCache(),
      chartTimeService as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      trainCompositionService as never,
    );
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(false);

    const splitResult: Service2CheckResult = {
      status: 'success',
      vacantBerth: { vbd: [], error: null },
      bookingPlan: [
        {
          instruction: 'FBD - MTJ - 3A',
          approx_price: 565,
          availability: 'AVL 7',
          departureTime: '17:45',
          arrivalTime: '21:30',
        },
        {},
      ],
      totalPrice: 565,
      trainSchedule: {
        trainNumber: '22443',
        trainName: 'Cnb Bdts Exp',
        stationFrom: 'CNB',
        stationTo: 'BDTS',
        stationList: [
          {
            stationCode: 'FBD',
            stationName: 'Farrukhabad',
            departureTime: '17:45',
            dayCount: 1,
          },
          {
            stationCode: 'MTJ',
            stationName: 'Mathura Jn',
            arrivalTime: '21:30',
            departureTime: '21:40',
            dayCount: 1,
          },
          {
            stationCode: 'BRC',
            stationName: 'Vadodara Jn',
            arrivalTime: '08:30',
            dayCount: 2,
          },
        ],
      },
    };

    const out = await svc.notifyUser({
      email: 'user@example.com',
      task: {
        trainNumber: '22443',
        trainName: 'Cnb Bdts Exp',
        fromStationCode: 'FBD',
        stationCode: 'FBD',
        toStationCode: 'BRC',
        journeyDate: new Date('2026-11-25T00:00:00.000Z'),
        trainStartDate: new Date('2026-11-25T00:00:00.000Z'),
        chartAt: new Date('2026-11-25T12:05:00.000Z'), // 5:35 PM IST (released)
      },
      result: splitResult,
    });

    expect(out.emailSent).toBe(true);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, , html] = sendEmail.mock.calls[0];

    // Ticket 1 boarding + destination time + chart released for Farrukhabad
    expect(html).toContain(
      'FBD - Farrukhabad (17:45) → MTJ - Mathura Jn (21:30)',
    );
    expect(html).toContain('Departure: 5:45 PM · Arrival: 9:30 PM');
    expect(html).toContain('Chart released for Farrukhabad');

    // Leg 2 (no ticket) boarding + destination time + chart released for Mathura Jn
    expect(html).toContain(
      'MTJ - Mathura Jn (21:40) → BRC - Vadodara Jn (08:30)',
    );
    expect(html).toContain('Departure: 9:40 PM · Arrival: 8:30 AM');
    expect(html).toContain('Chart released for Mathura Jn');
  });

  it('uses trainCompositionService fallback when chartTimeService has no entry for split station', async () => {
    const chartTimeService = {
      getChartMetaForTrainStation: jest.fn().mockResolvedValue(null),
    };
    const trainCompositionService = {
      fetchSourceStationChartMeta: jest
        .fn()
        .mockImplementation(({ sourceStation }: { sourceStation: string }) => {
          if (sourceStation === 'AGC') {
            return Promise.resolve({
              stationCode: 'AGC',
              chartOneTime: '18:00',
              chartOneDayOffset: 0,
            });
          }
          return Promise.resolve(null);
        }),
    };
    const svc = new NotificationService(
      mockConfig(),
      mockStationCache(),
      chartTimeService as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      trainCompositionService as never,
    );
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);

    await svc.notifyUser({
      email: 'user@example.com',
      task: {
        trainNumber: '12951',
        trainName: 'Rajdhani Exp',
        fromStationCode: 'NDLS',
        stationCode: 'NDLS',
        toStationCode: 'BPL',
        journeyDate: new Date('2026-10-01T00:00:00.000Z'),
        trainStartDate: new Date('2026-10-01T00:00:00.000Z'),
        chartAt: new Date('2026-10-01T10:30:00.000Z'),
      },
      result: {
        status: 'success',
        vacantBerth: { vbd: [], error: null },
        bookingPlan: [
          {
            instruction: 'NDLS - AGC - 3A',
            approx_price: 600,
            availability: 'AVL 4',
          },
          {
            instruction: 'AGC - BPL - 3A',
            approx_price: 900,
            availability: 'AVL 2',
          },
        ],
        trainSchedule: {
          trainNumber: '12951',
          trainName: 'Rajdhani Exp',
          stationFrom: 'NDLS',
          stationTo: 'BPL',
          stationList: [
            {
              stationCode: 'NDLS',
              stationName: 'New Delhi',
              departureTime: '16:55',
            },
            {
              stationCode: 'AGC',
              stationName: 'Agra Cantt',
              arrivalTime: '19:00',
              departureTime: '19:05',
            },
            {
              stationCode: 'BPL',
              stationName: 'Bhopal Jn',
              arrivalTime: '01:15',
            },
          ],
        },
      },
    });

    const [, , html] = sendEmail.mock.calls[0];
    expect(
      trainCompositionService.fetchSourceStationChartMeta,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        trainNumber: '12951',
        sourceStation: 'AGC',
      }),
    );
    expect(html).toContain('Departure: 4:55 PM · Arrival: 7:00 PM');
    expect(html).toContain('Departure: 7:05 PM · Arrival: 1:15 AM');
    expect(html).toContain('Chart released for New Delhi');
    expect(html).toContain('Chart released for Agra Cantt');
  });

  it('suppresses duplicate notifications when NotificationDeduplicationService returns false', async () => {
    const shouldSendNotificationMock = jest.fn().mockResolvedValue(false);
    const recordNotificationSentMock = jest.fn().mockResolvedValue(undefined);
    const mockDedup = {
      shouldSendNotification: shouldSendNotificationMock,
      recordNotificationSent: recordNotificationSentMock,
    } as unknown as NotificationDeduplicationService;

    const svc = new NotificationService(
      mockConfig(),
      mockStationCache(),
      undefined,
      undefined,
      undefined,
      mockDedup,
    );
    const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    const sendWhatsApp = jest
      .spyOn(svc, 'sendWhatsApp')
      .mockResolvedValue(true);

    const out = await svc.notifyUser({
      email: 'dup@example.com',
      mobile: '919876543210',
      task,
      result: successEmptyPlan,
    });

    expect(shouldSendNotificationMock).toHaveBeenCalledTimes(2);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(sendWhatsApp).not.toHaveBeenCalled();
    expect(recordNotificationSentMock).not.toHaveBeenCalled();
    expect(out).toEqual({
      emailSent: false,
      whatsappSent: false,
      emailSuppressed: true,
      whatsappSuppressed: true,
    });
  });

  it('records sent notification when NotificationDeduplicationService returns true and send succeeds', async () => {
    const shouldSendNotificationMock = jest.fn().mockResolvedValue(true);
    const recordNotificationSentMock = jest.fn().mockResolvedValue(undefined);
    const mockDedup = {
      shouldSendNotification: shouldSendNotificationMock,
      recordNotificationSent: recordNotificationSentMock,
    } as unknown as NotificationDeduplicationService;

    const svc = new NotificationService(
      mockConfig(),
      mockStationCache(),
      undefined,
      undefined,
      undefined,
      mockDedup,
    );
    jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
    jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);

    const out = await svc.notifyUser({
      email: 'dup@example.com',
      mobile: '919876543210',
      task,
      result: successEmptyPlan,
    });

    expect(out).toEqual({ emailSent: true, whatsappSent: true });
    expect(recordNotificationSentMock).toHaveBeenCalledTimes(2);
    expect(recordNotificationSentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: 'dup@example.com',
        channel: 'email',
        notificationType: 'no_seats',
      }),
    );
    expect(recordNotificationSentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: '919876543210',
        channel: 'whatsapp',
        notificationType: 'no_seats',
      }),
    );
  });

  describe('End-to-End False-Case & Duplicate Prevention Tests', () => {
    let inMemoryLogs: Array<{
      recipient: string;
      channel: string;
      trainNumber: string;
      journeyDate: Date;
      notificationType: string;
      sentAt: Date;
    }>;
    let dedupService: NotificationDeduplicationService;
    let mockPrisma: any;

    beforeEach(() => {
      inMemoryLogs = [];
      mockPrisma = {
        sentNotificationLog: {
          findFirst: jest.fn().mockImplementation(({ where }) => {
            const cutoff = where.sentAt?.gte;
            const targetDateStr =
              where.journeyDate instanceof Date
                ? where.journeyDate.toISOString().slice(0, 10)
                : String(where.journeyDate || '').slice(0, 10);
            return Promise.resolve(
              inMemoryLogs.find((log) => {
                const logDateStr =
                  log.journeyDate instanceof Date
                    ? log.journeyDate.toISOString().slice(0, 10)
                    : String(log.journeyDate || '').slice(0, 10);
                const matchType = where.notificationType?.in
                  ? where.notificationType.in.includes(log.notificationType)
                  : log.notificationType === where.notificationType;
                return (
                  log.recipient === where.recipient &&
                  log.channel === where.channel &&
                  log.trainNumber === where.trainNumber &&
                  logDateStr === targetDateStr &&
                  matchType &&
                  (!cutoff || log.sentAt >= cutoff)
                );
              }) || null,
            );
          }),
          create: jest.fn().mockImplementation(({ data }) => {
            const entry = { ...data, sentAt: new Date() };
            inMemoryLogs.push(entry);
            return Promise.resolve(entry);
          }),
        },
      };
      dedupService = new NotificationDeduplicationService(mockPrisma);
    });

    it('False Case 1: Prevents sending 4 duplicate emails when multiple tasks execute for the same user, train and date (jaip6433@gmail.com scenario)', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        undefined,
        undefined,
        dedupService,
      );

      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const testTask = {
        trainNumber: '12815',
        trainName: 'Nandan Kanan Exp',
        fromStationCode: 'MZP',
        toStationCode: 'ANVT',
        journeyDate: new Date('2026-08-25T00:00:00.000Z'),
      };

      // 1st task execution (e.g. 1st Chart task MZP -> ANVT)
      const res1 = await svc.notifyUser({
        email: 'jaip6433@gmail.com',
        task: testTask,
        result: successEmptyPlan,
      });

      // 2nd task execution (e.g. 2nd Chart task MZP -> ANVT)
      const res2 = await svc.notifyUser({
        email: 'jaip6433@gmail.com',
        task: testTask,
        result: successEmptyPlan,
      });

      // 3rd task execution (e.g. 1st Chart task PRYJ -> ANVT)
      const res3 = await svc.notifyUser({
        email: 'jaip6433@gmail.com',
        task: { ...testTask, fromStationCode: 'PRYJ' },
        result: successEmptyPlan,
      });

      // 4th task execution (e.g. 2nd Chart task PRYJ -> ANVT)
      const res4 = await svc.notifyUser({
        email: 'jaip6433@gmail.com',
        task: { ...testTask, fromStationCode: 'PRYJ' },
        result: successEmptyPlan,
      });

      // Assertions: 1st succeeded, 2nd, 3rd, and 4th were BLOCKED
      expect(res1.emailSent).toBe(true);
      expect(res2.emailSent).toBe(false);
      expect(res3.emailSent).toBe(false);
      expect(res4.emailSent).toBe(false);

      // Crucial: sendEmail was only invoked 1 time total instead of 4 times
      expect(sendEmailSpy).toHaveBeenCalledTimes(1);
    });

    it('False Case 2: Prevents sending 3 duplicate alternative train emails when multiple alerts fire for same train (connectkumar17@gmail.com scenario)', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        undefined,
        undefined,
        dedupService,
      );

      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const altTrains = [
        {
          train: { trainNumber: '17426', trainName: 'SNSI TPTY EXP' },
          alternatePath: {
            legs: [
              { from: 'GNT', to: 'TPTY', travelClass: '2A', isAvailable: true },
            ],
          },
        },
      ] as any;

      // 1st alternative train alert (e.g. from GNT -> TPTY)
      const res1 = await svc.notifyUser({
        email: 'connectkumar17@gmail.com',
        task: {
          trainNumber: '12734',
          trainName: 'Narayanadri Sf',
          fromStationCode: 'GNT',
          toStationCode: 'TPTY',
          journeyDate: new Date('2026-08-25T00:00:00.000Z'),
        },
        result: successEmptyPlan,
        alternativeTrains: altTrains,
      });

      // 2nd alternative train alert (e.g. from LPI -> TPTY for same train 12734)
      const res2 = await svc.notifyUser({
        email: 'connectkumar17@gmail.com',
        task: {
          trainNumber: '12734',
          trainName: 'Narayanadri Sf',
          fromStationCode: 'LPI',
          toStationCode: 'TPTY',
          journeyDate: new Date('2026-08-25T00:00:00.000Z'),
        },
        result: successEmptyPlan,
        alternativeTrains: altTrains,
      });

      // 3rd alternative train alert via notifyUserAlternativeTrains
      const res3 = await svc.notifyUserAlternativeTrains({
        email: 'connectkumar17@gmail.com',
        originalTrainNumber: '12734',
        originalTrainName: 'Narayanadri Sf',
        fromStationCode: 'GNT',
        toStationCode: 'TPTY',
        journeyDate: new Date('2026-08-25T00:00:00.000Z'),
        alternativeTrains: altTrains,
      });

      // Assertions: 1st email sent, 2nd and 3rd emails suppressed
      expect(res1.emailSent).toBe(true);
      expect(res2.emailSent).toBe(false);
      expect(res3.emailSent).toBe(false);

      // Crucial: sendEmail was only invoked 1 time total instead of 3 times
      expect(sendEmailSpy).toHaveBeenCalledTimes(1);
    });

    it('False Case 3: Does NOT falsely suppress emails for different train numbers or different dates', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        undefined,
        undefined,
        dedupService,
      );

      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);

      // Alert for Train 12815 on 2026-08-25
      const res1 = await svc.notifyUser({
        email: 'user@example.com',
        task: {
          trainNumber: '12815',
          trainName: 'Nandan Kanan Exp',
          fromStationCode: 'MZP',
          toStationCode: 'ANVT',
          journeyDate: new Date('2026-08-25T00:00:00.000Z'),
        },
        result: successEmptyPlan,
      });

      // Alert for Train 12734 on 2026-08-25 (different train number)
      const res2 = await svc.notifyUser({
        email: 'user@example.com',
        task: {
          trainNumber: '12734',
          trainName: 'Narayanadri Sf',
          fromStationCode: 'GNT',
          toStationCode: 'TPTY',
          journeyDate: new Date('2026-08-25T00:00:00.000Z'),
        },
        result: successEmptyPlan,
      });

      // Alert for Train 12815 on 2026-08-28 (different date)
      const res3 = await svc.notifyUser({
        email: 'user@example.com',
        task: {
          trainNumber: '12815',
          trainName: 'Nandan Kanan Exp',
          fromStationCode: 'MZP',
          toStationCode: 'ANVT',
          journeyDate: new Date('2026-08-28T00:00:00.000Z'),
        },
        result: successEmptyPlan,
      });

      // All distinct trains/dates must send successfully
      expect(res1.emailSent).toBe(true);
      expect(res2.emailSent).toBe(true);
      expect(res3.emailSent).toBe(true);
      expect(sendEmailSpy).toHaveBeenCalledTimes(3);
    });
  });

  describe('sendTatkalAlertConfirmation', () => {
    it('sends Tatkal alert confirmation email with proper parameters', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);

      const result = await svc.sendTatkalAlertConfirmation({
        email: 'passenger@example.com',
        category: 'AC',
        journeyDate: '2026-09-15',
        tatkalDate: '2026-09-14',
        tatkalTime: '10:00:00 AM IST',
        trainNumber: '12951',
        trainName: 'Mumbai Rajdhani',
      });

      expect(result.emailSent).toBe(true);
      expect(sendEmailSpy).toHaveBeenCalledTimes(1);
      expect(sendEmailSpy).toHaveBeenCalledWith(
        'passenger@example.com',
        expect.stringContaining(
          'AC Classes Opens on 2026-09-14 at 10:00:00 AM IST',
        ),
        expect.stringContaining('Your AC Classes Tatkal Alert Is Active!'),
      );
    });
  });

  describe('sendChartAlertConfirmation', () => {
    it('sends confirmation email and whatsapp when both are provided', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const sendWhatsAppSpy = jest
        .spyOn(svc, 'sendWhatsApp')
        .mockResolvedValue(true);

      const result = await svc.sendChartAlertConfirmation({
        email: 'passenger@example.com',
        mobile: '9876543210',
        trainNumber: '12951',
        trainName: 'Mumbai Tejas Rajdhani',
        fromStationCode: 'MMCT',
        toStationCode: 'NDLS',
        journeyDate: '2026-10-01',
        classCode: '3A',
        amount: 25,
        paymentRef: 'ref_123',
        chartTimes: [
          { label: 'Chart 1', chartAt: '2026-09-30T20:00:00.000Z' },
          { label: 'Chart 2', chartAt: '2026-10-01T05:30:00.000Z' },
        ],
      });

      expect(result.emailSent).toBe(true);
      expect(result.whatsappSent).toBe(true);
      expect(sendEmailSpy).toHaveBeenCalledTimes(1);
      expect(sendEmailSpy).toHaveBeenCalledWith(
        'passenger@example.com',
        expect.stringContaining('12951'),
        expect.stringContaining('Your chart alert is active'),
      );
      const emailHtml = sendEmailSpy.mock.calls[0][2];
      expect(emailHtml).toContain('Chart preparation schedule');
      expect(emailHtml).toContain('Chart 1');
      expect(emailHtml).toContain('Chart 2');
      expect(emailHtml).toContain('We check for seats');
      expect(emailHtml).toContain('email and WhatsApp');
      expect(emailHtml).not.toContain('You will get a call from');

      expect(sendWhatsAppSpy).toHaveBeenCalledTimes(1);
      expect(sendWhatsAppSpy).toHaveBeenCalledWith(
        '9876543210',
        expect.stringContaining('LastBerth Chart Alert Active'),
        expect.objectContaining({ templateName: 'chart_alert_confirmed' }),
      );
      const whatsappText = sendWhatsAppSpy.mock.calls[0][1];
      expect(whatsappText).toContain('Chart Preparation Schedule (2 Times)');
      expect(whatsappText).toContain('• *Chart 1:*');
      expect(whatsappText).toContain('• *Chart 2:*');
      expect(whatsappText).toContain('Payment ID:* ref_123');
      expect(whatsappText).toContain(
        'find you tickets at the time of chart prepare',
      );
    });

    it('mentions the caller ID and chart times when the user opted in for a call', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);

      await svc.sendChartAlertConfirmation({
        email: 'passenger@example.com',
        trainNumber: '12951',
        fromStationCode: 'MMCT',
        journeyDate: '2026-10-01',
        classCode: '3A',
        phoneCallConsent: true,
        chartTimes: [
          { label: 'Chart 1', chartAt: '2026-09-30T15:15:00.000Z' },
          { label: 'Chart 2', chartAt: '2026-10-01T05:30:00.000Z' },
        ],
      });

      const emailHtml = sendEmailSpy.mock.calls[0][2];
      expect(emailHtml).toContain(
        'You will get a call from +918064276144 at 30 Sep 2026, 8:45 PM IST and 1 Oct 2026, 11:00 AM IST.',
      );
    });

    it('sends only email when mobile is omitted', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const sendWhatsAppSpy = jest
        .spyOn(svc, 'sendWhatsApp')
        .mockResolvedValue(true);

      const result = await svc.sendChartAlertConfirmation({
        email: 'passenger@example.com',
        trainNumber: '12951',
        fromStationCode: 'MMCT',
        journeyDate: '2026-10-01',
        classCode: 'SL',
      });

      expect(result.emailSent).toBe(true);
      expect(result.whatsappSent).toBe(false);
      expect(sendEmailSpy).toHaveBeenCalledTimes(1);
      expect(sendWhatsAppSpy).not.toHaveBeenCalled();
    });

    it('sends only whatsapp when email is omitted', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      const sendEmailSpy = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const sendWhatsAppSpy = jest
        .spyOn(svc, 'sendWhatsApp')
        .mockResolvedValue(true);

      const result = await svc.sendChartAlertConfirmation({
        mobile: '9876543210',
        trainNumber: '12951',
        fromStationCode: 'MMCT',
        journeyDate: '2026-10-01',
        classCode: 'SL',
      });

      expect(result.emailSent).toBe(false);
      expect(result.whatsappSent).toBe(true);
      expect(sendEmailSpy).not.toHaveBeenCalled();
      expect(sendWhatsAppSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('notifyChartPrepared', () => {
    const chartPreparedParams = {
      email: 'a@example.com',
      mobile: '919999999999',
      trainNumber: '12310',
      trainName: 'RJPB TEJAS RAJ',
      journeyDate: new Date('2026-09-05T00:00:00.000Z'),
      chartPreparationText: 'Chart for 12310 was prepared at 16:30 IST.',
    };

    it('sends the chart-prepared email and WhatsApp with a check-tickets shortlink', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        {
          createShortLink: jest.fn().mockImplementation(({ url, payload }) => {
            expect(url).toContain('/search?');
            expect(url).toContain('trainNo=12310');
            expect(url).toContain('date=2026-09-05');
            expect(payload).toMatchObject({
              type: 'chart_prepared_check_tickets',
              trainNumber: '12310',
            });
            return Promise.resolve('https://lastberth.com/s/abc123');
          }),
        } as never,
      );
      const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const sendWhatsApp = jest
        .spyOn(svc, 'sendWhatsApp')
        .mockResolvedValue(true);

      const out = await svc.notifyChartPrepared(chartPreparedParams);

      expect(out).toEqual({ emailSent: true, whatsappSent: true });
      expect(sendEmail).toHaveBeenCalledTimes(1);
      expect(sendWhatsApp).toHaveBeenCalledTimes(1);

      const [, subject, html] = sendEmail.mock.calls[0];
      expect(subject).toContain('Chart prepared for 12310 RJPB TEJAS RAJ');
      expect(html).toContain(
        'The chart has been prepared for train 12310 RJPB TEJAS RAJ at Chart for 12310 was prepared at 16:30 IST.',
      );
      expect(html).toContain('Check for available tickets on');
      expect(html).toContain('https://lastberth.com/s/abc123');

      const [, whatsAppText] = sendWhatsApp.mock.calls[0];
      expect(whatsAppText).toContain(
        'The chart has been prepared for train 12310 RJPB TEJAS RAJ at Chart for 12310 was prepared at 16:30 IST.',
      );
      expect(whatsAppText).toContain(
        'Check for available tickets on https://lastberth.com/s/abc123',
      );
    });

    it('returns both flags false when no contact is provided', async () => {
      const svc = new NotificationService(mockConfig(), mockStationCache());
      const out = await svc.notifyChartPrepared({
        ...chartPreparedParams,
        email: undefined,
        mobile: undefined,
      });
      expect(out).toEqual({ emailSent: false, whatsappSent: false });
    });

    it('returns both flags false when the recipient has unsubscribed', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        undefined,
        undefined,
        undefined,
        {
          isUnsubscribed: jest.fn().mockResolvedValue(true),
        } as never,
      );
      const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const out = await svc.notifyChartPrepared(chartPreparedParams);
      expect(out).toEqual({
        emailSent: false,
        whatsappSent: false,
        emailSuppressed: true,
        whatsappSuppressed: true,
      });
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('sends only WhatsApp when no email is provided', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        {
          createShortLink: jest
            .fn()
            .mockResolvedValue('https://lastberth.com/s/abc'),
        } as never,
      );
      const sendEmail = jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      const sendWhatsApp = jest
        .spyOn(svc, 'sendWhatsApp')
        .mockResolvedValue(true);

      const out = await svc.notifyChartPrepared({
        ...chartPreparedParams,
        email: undefined,
      });

      expect(out).toEqual({ emailSent: false, whatsappSent: true });
      expect(sendEmail).not.toHaveBeenCalled();
      expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    });

    it('does not append a Claim Refund link when the chart-prepared alert is paid', async () => {
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        {
          createShortLink: jest
            .fn()
            .mockResolvedValue('https://lastberth.com/s/abc123'),
        } as never,
      );
      const sendWhatsApp = jest
        .spyOn(svc, 'sendWhatsApp')
        .mockResolvedValue(true);

      await svc.notifyChartPrepared({
        ...chartPreparedParams,
        email: undefined,
        isPaid: true,
      });

      expect(sendWhatsApp).toHaveBeenCalledTimes(1);
      const [, whatsAppText] = sendWhatsApp.mock.calls[0];
      expect(whatsAppText).not.toContain('Claim Refund');
      expect(whatsAppText).not.toContain('/refund');
      expect(whatsAppText).not.toContain('Unsubscribe:');
    });
  });

  describe('seats-found phone calls', () => {
    const consentedPrisma = {
      journeyMonitorContact: {
        findUnique: jest.fn(),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({ name: 'Asha' }),
      },
    };

    function callService(opts?: {
      consent?: boolean;
      queued?: boolean;
      apiKey?: string;
      shouldCall?: boolean;
      unsubscribed?: boolean;
    }) {
      consentedPrisma.journeyMonitorContact.findUnique.mockResolvedValue({
        phoneCallConsent: opts?.consent ?? true,
        mobile: '919876543210',
      });
      const bolna = {
        apiKey: () => opts?.apiKey ?? 'bolna-key',
        placeCall: jest.fn().mockResolvedValue({
          queued: opts?.queued ?? true,
          executionId: 'exec-1',
        }),
      };
      const dedup = {
        shouldSendNotification: jest.fn((params: { channel: string }) =>
          Promise.resolve(
            params.channel === 'call' ? (opts?.shouldCall ?? true) : true,
          ),
        ),
        recordNotificationSent: jest.fn().mockResolvedValue(undefined),
      };
      const svc = new NotificationService(
        mockConfig(),
        mockStationCache(),
        undefined,
        undefined,
        undefined,
        dedup as never,
        opts?.unsubscribed
          ? ({ isUnsubscribed: jest.fn().mockResolvedValue(true) } as never)
          : undefined,
        consentedPrisma as never,
        undefined,
        bolna as never,
      );
      jest.spyOn(svc, 'sendEmail').mockResolvedValue(true);
      jest.spyOn(svc, 'sendWhatsApp').mockResolvedValue(true);
      return { svc, bolna, dedup };
    }

    const callTask = {
      ...task,
      journeyRequestId: 'jid-call',
      classCode: '3A',
    };

    it('mentions the caller ID and chart time in the seats-found email when consent is stored', async () => {
      const { svc } = callService();
      const sendEmail = jest.spyOn(svc, 'sendEmail');
      await svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: {
          ...callTask,
          chartAt: new Date('2026-04-03T14:00:00.000Z'),
        },
        result: successWithTickets,
      });
      expect(sendEmail).toHaveBeenCalledWith(
        'asha@example.com',
        expect.any(String),
        expect.stringContaining(
          'You will get a call from +918064276144 at 3 Apr 2026, 7:30 PM IST.',
        ),
        expect.anything(),
      );
    });

    it('omits the call notice from the seats-found email when consent is missing', async () => {
      const { svc } = callService({ consent: false });
      await svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect((svc.sendEmail as jest.Mock).mock.calls[0][2]).not.toContain(
        'You will get a call from',
      );
    });

    it('places a Bolna call when seats are found and consent is stored', async () => {
      const { svc, bolna, dedup } = callService();
      await svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect(bolna.placeCall).toHaveBeenCalledWith({
        recipientPhone: '9876543210',
        userData: expect.objectContaining({
          user_name: 'Asha',
          train_number: task.trainNumber,
          boarding_station: 'New Delhi',
          travel_class: '3A',
        }),
      });
      expect(dedup.recordNotificationSent).toHaveBeenCalledWith(
        expect.objectContaining({ channel: 'call' }),
      );
    });

    it('does not call when consent is missing', async () => {
      const { svc, bolna } = callService({ consent: false });
      await svc.notifyUser({
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect(bolna.placeCall).not.toHaveBeenCalled();
    });

    it('still sends email when the Bolna call fails', async () => {
      const { svc, bolna } = callService({ queued: false });
      const out = await svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect(bolna.placeCall).toHaveBeenCalled();
      expect(out.emailSent).toBe(true);
    });

    it('skips the call when seats are not found, the key is missing, or the call was already logged', async () => {
      const noSeats = callService();
      await noSeats.svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successEmptyPlan,
      });
      expect(noSeats.bolna.placeCall).not.toHaveBeenCalled();

      const noKey = callService({ apiKey: '' });
      await noKey.svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect(noKey.bolna.placeCall).not.toHaveBeenCalled();

      const duplicate = callService({ shouldCall: false });
      const out = await duplicate.svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect(duplicate.bolna.placeCall).not.toHaveBeenCalled();
      expect(out.emailSent).toBe(true);
    });

    it('does not call an unsubscribed mobile', async () => {
      const { svc, bolna } = callService({ unsubscribed: true });
      await svc.notifyUser({
        email: 'asha@example.com',
        mobile: '9876543210',
        task: callTask,
        result: successWithTickets,
      });
      expect(bolna.placeCall).not.toHaveBeenCalled();
    });
  });
});
