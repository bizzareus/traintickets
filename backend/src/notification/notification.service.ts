import { Injectable, Optional, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import {
  isFilledPlanItem,
  type BookingPlanItem,
  type Service2CheckResult,
} from '../service2/service2.service';
import type { ChartTimeAvailabilityTask } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StationCacheService } from '../cache/station-cache.service';
import { ShortLinkService } from '../short-link/short-link.service';
import { ChartTimeService } from '../chart-time/chart-time.service';
import { TrainCompositionService } from '../train-composition/train-composition.service';
import { Msg91Provider } from './whatsapp-providers/msg91.provider';
import { WhatsAppProviderFactory } from './whatsapp-providers/whatsapp.provider-factory';
import type { SendWhatsAppPayload } from './whatsapp-providers/whatsapp-provider.interface';
import { buildUnsubscribeUrl } from './unsubscribe-token';
import {
  escapeHtml,
  formatChartTimeIst,
  firstPlannedClassCode,
  formatJourneyRoute,
  getStationNameMap,
  extractJourneyLegCoverage,
  hasBookablePlanForNotification,
  normalizeE164Mobile,
  toShortLinkCode,
  formatJourneyDateReadable,
  formatSegmentScheduleTimes,
  buildSegmentBookUrl,
  formatSegmentRoute,
  formatEndpointRoute,
  formatLegBoardingDestinationTimes,
  resolveLegScheduleTimes,
  resolveTrainStartDateStr,
  journeyDateAtStation,
  type JourneyLegCoverage,
  type RefundInfo,
} from './notification.helpers';
import { DateTime } from 'luxon';
import {
  renderSeatsFoundEmailHtml,
  renderSeatTicketCardHtml,
  renderNoTicketLegCardHtml,
  renderFollowUpLegEmailHtml,
  renderNoSeatsEmailHtml,
  renderAlternativeTrainsEmailHtml,
  renderChartPreparedNoDestinationEmailHtml,
  renderAbandonedBookingReminderHtml,
  renderCreditRetargetingHtml,
  getCreditRetargetingSubject,
  type CreditRetargetingTemplateParams,
  type AbandonedBookingReminderTemplateParams,
  renderAlertFailureEmailHtml,
  renderAdminMonitoringEmailHtml,
  renderRefundRequestAdminEmailHtml,
  renderTatkalAlertEmailHtml,
  buildTatkalAlertWhatsAppText,
  renderChartAlertConfirmationEmailHtml,
  buildChartAlertConfirmationWhatsAppText,
  formatChartAtDateTime,
  chartScheduleTimesWithIst,
  type ChartAlertConfirmationParams,
  buildChartPreparedNoDestinationWhatsAppText,
  buildWhatsAppSeatsFoundText,
  buildFollowUpLegWhatsAppText,
  buildNoSeatsWhatsAppText,
  buildAlternativeTrainsWhatsAppText,
  renderAutomaticDeliveryFailureRefundEmailHtml,
  renderManualRefundProcessedEmailHtml,
  type ManualRefundProcessedEmailParams,
  type AdminMonitoringPaymentDetails,
} from './templates';
import type { BestTrainCandidateResult } from '../booking-v2/booking-v2.service';

import { NotificationDeduplicationService } from './notification-deduplication.service';
import { BolnaCallService } from './bolna-call.service';
import {
  bolnaFromPhoneNumber,
  buildSeatsFoundCallUserData,
  phoneCallEmailNotice,
} from './bolna-call.helpers';
import { NotificationUnsubscribeService } from './notification-unsubscribe.service';
import { posthog } from '../instrument';
import { METRIC } from '../common/metric-names';

const RESEND_FROM =
  process.env.RESEND_FROM ||
  'LastBerth Notifications <notification@lastberth.com>';
export const DEFAULT_MONITORING_ADMIN_EMAIL = 'me@kartikarora.in';

/** Normalize mobile to E.164 for WhatsApp (e.g. 919876543210). */
export function toE164(mobile: string): string {
  return normalizeE164Mobile(mobile);
}

export type { JourneyLegCoverage };

export type NotificationResult = {
  emailSent: boolean;
  whatsappSent: boolean;
  emailSuppressed?: boolean;
  whatsappSuppressed?: boolean;
};

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly resendKey: string | undefined;
  private readonly resend: Resend | null;
  /** Receives a one-off email when POST /api/availability/journey creates monitoring tasks. */
  readonly monitoringAdminEmail: string;

  constructor(
    private config: ConfigService,
    private readonly stationCache: StationCacheService,
    @Optional() private readonly chartTimeService?: ChartTimeService,
    @Optional() private readonly shortLinkService?: ShortLinkService,
    @Optional()
    private readonly whatsAppProviderFactory?: WhatsAppProviderFactory,
    @Optional()
    private readonly deduplicationService?: NotificationDeduplicationService,
    @Optional()
    private readonly unsubscribeService?: NotificationUnsubscribeService,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly trainCompositionService?: TrainCompositionService,
    @Optional()
    private readonly bolnaCallService?: BolnaCallService,
  ) {
    this.resendKey = this.config.get<string>('RESEND_API_KEY');
    this.resend = this.resendKey ? new Resend(this.resendKey) : null;
    this.monitoringAdminEmail =
      this.config.get<string>('MONITORING_ADMIN_EMAIL')?.trim() ||
      DEFAULT_MONITORING_ADMIN_EMAIL;
  }

  private bolnaFromPhone(): string {
    return bolnaFromPhoneNumber(
      this.config.get<string>('BOLNA_FROM_PHONE_NUMBER'),
    );
  }

  async sendWhatsApp(
    mobile: string,
    message: string,
    options?: {
      templateName?: string;
      broadcastName?: string;
      parameters?: Array<{ name: string; value: string }>;
      skipFailureReport?: boolean;
    },
  ): Promise<boolean> {
    console.info('whatsapp service was called');
    const provider =
      this.whatsAppProviderFactory ??
      new WhatsAppProviderFactory(this.config, new Msg91Provider(this.config));

    const payload: SendWhatsAppPayload = {
      mobile,
      text: message,
      templateName: options?.templateName,
      broadcastName: options?.broadcastName,
      parameters: options?.parameters,
    };

    let sent = false;
    try {
      sent = await provider.sendWhatsApp(payload);
    } catch (err) {
      console.error('WhatsApp send thrown error:', err);
    }

    posthog?.metrics.count(METRIC.NOTIFICATIONS_SENT, 1, {
      attributes: {
        channel: 'whatsapp',
        outcome: sent ? 'success' : 'failure',
      },
    });
    return sent;
  }

  async sendEmail(
    to: string,
    subject: string,
    html: string,
    options?: {
      skipFailureReport?: boolean;
      skipBcc?: boolean;
      attachments?: Array<{ filename: string; content: Buffer }>;
    },
  ): Promise<boolean> {
    console.info('email service was called');
    const isToAdmin =
      to.trim().toLowerCase() === this.monitoringAdminEmail.toLowerCase();

    if (!this.resend) {
      if (!isToAdmin && !options?.skipFailureReport) {
        void this.sendAlertFailureReport({
          alertType: 'Email Alert',
          recipientEmail: to,
          failureReason:
            'Resend API key is not configured (RESEND_API_KEY missing)',
          logs: `Attempted to send email to ${to} with subject "${subject}"`,
          payload: { to, subject },
        });
      }
      return false;
    }
    try {
      console.info('sending email message', { RESEND_FROM, to, subject });
      // BCC the owner on every outbound email (skip if they're the recipient or if skipBcc is set).
      const bcc =
        !options?.skipBcc &&
        this.monitoringAdminEmail &&
        this.monitoringAdminEmail.toLowerCase() !== to.trim().toLowerCase()
          ? [this.monitoringAdminEmail]
          : undefined;
      const response = await this.resend.emails.send({
        from: RESEND_FROM,
        to: [to],
        ...(bcc ? { bcc } : {}),
        subject,
        html,
        ...(options?.attachments?.length
          ? { attachments: options.attachments }
          : {}),
      });
      if (response.error || !response.data?.id) {
        throw new Error(
          response.error?.message || 'Resend did not return a message ID',
        );
      }
      posthog?.metrics.count(METRIC.NOTIFICATIONS_SENT, 1, {
        attributes: { channel: 'email', outcome: 'success' },
      });
      return true;
    } catch (err) {
      console.error('Resend email send failed', err);
      posthog?.metrics.count(METRIC.NOTIFICATIONS_SENT, 1, {
        attributes: { channel: 'email', outcome: 'failure' },
      });
      if (!isToAdmin && !options?.skipFailureReport) {
        const errMessage =
          err instanceof Error ? err.stack || err.message : String(err);
        void this.sendAlertFailureReport({
          alertType: 'Email Alert',
          recipientEmail: to,
          failureReason: 'Resend emails.send threw an exception',
          logs: errMessage,
          payload: { to, subject },
        });
      }
      return false;
    }
  }

  async sendTatkalAlertConfirmation(params: {
    email?: string;
    mobile?: string;
    category: 'AC' | 'NON_AC';
    journeyDate: string;
    tatkalDate: string;
    tatkalTime: string;
    trainNumber?: string;
    trainName?: string;
    originOffsetDays?: number;
  }): Promise<{ emailSent: boolean; whatsappSent: boolean }> {
    let emailSent = false;
    let whatsappSent = false;

    const isAc = params.category === 'AC';
    const freezeWindow = isAc
      ? '09:50 AM – 10:10 AM IST'
      : '10:50 AM – 11:10 AM IST';
    const loginTime = isAc ? '09:58 AM IST' : '10:58 AM IST';

    if (params.email?.trim()) {
      const email = params.email.trim();
      const subject = `🔔 Tatkal Alert Confirmed: ${isAc ? 'AC Classes' : 'Sleeper / 2S'} Opens on ${params.tatkalDate} at ${params.tatkalTime}`;
      const html = renderTatkalAlertEmailHtml({
        category: params.category,
        journeyDateReadable: params.journeyDate,
        tatkalDateReadable: params.tatkalDate,
        tatkalTimeFormatted: params.tatkalTime,
        masterListFreezeWindow: freezeWindow,
        recommendedLoginTime: loginTime,
        trainNumber: params.trainNumber,
        trainName: params.trainName,
      });

      emailSent = await this.sendEmail(email, subject, html);
    }

    if (params.mobile?.trim()) {
      const message = buildTatkalAlertWhatsAppText({
        trainNumber: params.trainNumber,
        trainName: params.trainName,
        tatkalDate: params.tatkalDate,
        tatkalTime: params.tatkalTime,
        journeyDate: params.journeyDate,
        freezeWindow,
      });

      // Matches MSG91 `tatkal_alert_confirmed`: {{1}} train, {{2}} tatkal
      // date, {{3}} tatkal time, {{4}} journey date, {{5}} class,
      // {{6}} master-list freeze time.
      whatsappSent = await this.sendWhatsApp(params.mobile.trim(), message, {
        templateName: 'tatkal_alert_confirmed',
        broadcastName: 'lastberth_tatkal_confirmed',
        parameters: [
          {
            name: 'train',
            value: params.trainName
              ? `${params.trainName} (${params.trainNumber})`
              : (params.trainNumber ?? 'your train'),
          },
          { name: 'tatkal_date', value: params.tatkalDate },
          { name: 'tatkal_time', value: params.tatkalTime },
          { name: 'journey_date', value: params.journeyDate },
          {
            name: 'class',
            value: isAc ? 'AC Classes' : 'Sleeper / 2S',
          },
          { name: 'freeze_time', value: freezeWindow.split('–')[0].trim() },
        ],
        skipFailureReport: true,
      });
    }

    return { emailSent, whatsappSent };
  }

  async sendChartAlertConfirmation(
    params: ChartAlertConfirmationParams,
  ): Promise<{ emailSent: boolean; whatsappSent: boolean }> {
    let emailSent = false;
    let whatsappSent = false;

    if (params.email?.trim()) {
      const email = params.email.trim();
      const trainLabel = params.trainName
        ? `${params.trainName} (${params.trainNumber})`
        : `Train ${params.trainNumber}`;
      const subject = `🔔 Chart Alert Confirmed: ${trainLabel}`;
      const html = renderChartAlertConfirmationEmailHtml({
        ...params,
        phoneCallNotice: params.phoneCallConsent
          ? phoneCallEmailNotice({
              fromPhone: this.bolnaFromPhone(),
              times: chartScheduleTimesWithIst(params.chartTimes),
            })
          : undefined,
      });

      emailSent = await this.sendEmail(email, subject, html);
    }

    if (params.mobile?.trim()) {
      const message = buildChartAlertConfirmationWhatsAppText(params);
      const confirmTrainLabel = params.trainName
        ? `${params.trainName} (${params.trainNumber})`
        : `Train ${params.trainNumber}`;
      const confirmRoute = params.toStationCode
        ? `${params.fromStationCode} → ${params.toStationCode}`
        : params.fromStationCode;
      const confirmSchedule = (params.chartTimes || [])
        .map((item, idx) => {
          const timeStr =
            item.formattedDateTime ||
            (item.chartAt ? formatChartAtDateTime(item.chartAt) : '');
          if (!timeStr) return '';
          const label =
            item.label ||
            (params.chartTimes && params.chartTimes.length > 1
              ? `Chart ${idx + 1}`
              : 'Chart 1');
          return `${label}: ${timeStr}`;
        })
        .filter(Boolean)
        .join(' | ');
      // Matches MSG91 `chart_alert_confirmed`: {{1}} train, {{2}} route,
      // {{3}} date, {{4}} class, {{5}} payment/schedule block.
      whatsappSent = await this.sendWhatsApp(params.mobile.trim(), message, {
        templateName: 'chart_alert_confirmed',
        broadcastName: 'lastberth_chart_alert_confirmed',
        parameters: [
          { name: 'train', value: confirmTrainLabel },
          { name: 'route', value: confirmRoute },
          {
            name: 'journey_date',
            value: formatJourneyDateReadable(params.journeyDate),
          },
          {
            name: 'class',
            value: (params.classCode || 'All Classes').trim().toUpperCase(),
          },
          {
            name: 'payment_schedule',
            value: [
              params.amount || params.paymentRef
                ? `Payment: ${params.amount ? `₹${params.amount} (Confirmed)` : 'Confirmed'}${params.paymentRef ? ` | ID: ${params.paymentRef}` : ''}`
                : '',
              confirmSchedule || 'Charts typically 4-8h before departure',
            ]
              .filter(Boolean)
              .join('\n'),
          },
        ],
        skipFailureReport: true,
      });
    }

    return { emailSent, whatsappSent };
  }

  async sendAutomaticDeliveryFailureRefundEmail(params: {
    email: string;
    trainNumber: string;
    journeyDate: string;
    amount: number;
    refundId?: string;
  }): Promise<boolean> {
    return this.sendEmail(
      params.email,
      `Automatic refund issued - Train ${params.trainNumber}`,
      renderAutomaticDeliveryFailureRefundEmailHtml(params),
    );
  }

  async sendManualRefundProcessedEmail(
    params: ManualRefundProcessedEmailParams,
  ): Promise<boolean> {
    const trainLabel = params.trainName?.trim()
      ? `Train ${params.trainNumber} (${params.trainName.trim()})`
      : `Train ${params.trainNumber}`;
    const subject = `Refund processed: ₹${params.amount} for ${trainLabel} - LastBerth`;
    return this.sendEmail(
      params.email,
      subject,
      renderManualRefundProcessedEmailHtml(params),
    );
  }

  async sendAlertFailureReport(params: {
    alertType: string;
    recipientMobile?: string | null;
    recipientEmail?: string | null;
    trainNumber?: string | null;
    trainName?: string | null;
    fromStationCode?: string | null;
    toStationCode?: string | null;
    journeyDate?: string | Date | null;
    failureReason: string;
    logs?: string | null;
    payload?: any;
  }): Promise<boolean> {
    if (!this.resend) {
      console.error(
        '[ALERT FAILURE REPORT] Cannot send failure email: Resend API key is not configured',
        params,
      );
      return false;
    }

    const adminEmail = this.monitoringAdminEmail;
    const routeLabel = [params.fromStationCode, params.toStationCode]
      .filter(Boolean)
      .join(' → ');

    const subject = `[ALERT FAILURE] ${params.alertType} failed${
      params.trainNumber ? ` for Train ${params.trainNumber}` : ''
    }${routeLabel ? ` (${routeLabel})` : ''}`;

    const html = renderAlertFailureEmailHtml(params);

    try {
      await this.resend.emails.send({
        from: RESEND_FROM,
        to: [adminEmail],
        subject,
        html,
      });
      console.info(
        `[ALERT FAILURE REPORT] Sent failure report email to ${adminEmail} for ${params.alertType}`,
      );
      return true;
    } catch (err) {
      console.error(
        '[ALERT FAILURE REPORT] Exception while sending alert failure report email',
        err,
      );
      return false;
    }
  }

  /**
   * Notify the product owner that someone started chart monitoring (journey tasks).
   * Intended to be called without awaiting so the API response is not delayed.
   */
  async sendAdminMonitoringRequestEmail(params: {
    journeyRequestId: string;
    taskCount: number;
    trainNumber: string;
    trainName?: string;
    fromStationCode: string;
    toStationCode: string;
    journeyDate: string;
    classCode: string;
    stationCodesToMonitor?: string[];
    userEmail?: string;
    userMobile?: string;
    payment?: AdminMonitoringPaymentDetails | null;
  }): Promise<boolean> {
    if (!this.resend) {
      return false;
    }
    const to = this.monitoringAdminEmail;
    if (!to) {
      return false;
    }

    const subject = `[LastBerth] Monitoring requested — ${params.trainNumber} (${params.journeyDate})`;
    const html = renderAdminMonitoringEmailHtml(params);
    return this.sendEmail(to, subject, html);
  }

  /**
   * Notify the product owner that someone submitted the /refund form.
   * Fire-and-forget from the refund-request service.
   */
  async sendRefundRequestAdminEmail(params: {
    id: string;
    email: string;
    trainNumber: string;
    journeyDate: string;
    txnId?: string | null;
    createdAt: string;
    duplicate: boolean;
  }): Promise<boolean> {
    if (!this.resend) {
      return false;
    }
    const to = this.monitoringAdminEmail;
    if (!to) {
      return false;
    }

    const subject = `[LastBerth] Refund requested — ${params.trainNumber} (${params.journeyDate})`;
    const html = renderRefundRequestAdminEmailHtml(params);
    return this.sendEmail(to, subject, html);
  }

  /**
   * Send an abandoned booking recovery reminder email to a customer who initiated
   * a booking but has not yet paid.
   */
  async sendAbandonedBookingReminder(
    params: AbandonedBookingReminderTemplateParams & { to: string },
  ): Promise<boolean> {
    const html = renderAbandonedBookingReminderHtml(params);
    const subject = `Complete your booking for Train ${params.trainNumber} (${params.fromStationCode} → ${params.toStationCode}) — LastBerth`;
    return this.sendEmail(params.to, subject, html, { skipBcc: true });
  }

  /** Credit-purchase retargeting email (reminder, quota extension, discount). */
  async sendCreditRetargetingEmail(
    params: Omit<CreditRetargetingTemplateParams, 'unsubscribeUrl'> & {
      to: string;
    },
  ): Promise<boolean> {
    const template = {
      ...params,
      unsubscribeUrl: buildUnsubscribeUrl(params.to),
    };
    return this.sendEmail(
      params.to,
      getCreditRetargetingSubject(template),
      renderCreditRetargetingHtml(template),
      { skipBcc: false },
    );
  }

  private async getStationChartOpenTimeLabel(params: {
    trainNumber: string;
    stationCode: string;
    stationName?: string;
    journeyDateStr: string;
    trainStartDateStr?: string;
    legJourneyDateStr?: string;
    taskChartAt?: Date;
    taskStationCode?: string;
    result?: Service2CheckResult;
  }): Promise<{
    label?: string;
    isReleased: boolean;
    hasFutureChart: boolean;
    isSecondChart: boolean;
    formattedChartTime?: string;
  }> {
    const {
      trainNumber,
      stationCode,
      stationName,
      journeyDateStr,
      trainStartDateStr,
      legJourneyDateStr,
      taskChartAt,
      taskStationCode,
      result,
    } = params;
    const displayName = stationName || stationCode;
    const stationU = stationCode.trim().toUpperCase();
    const taskStationU = taskStationCode?.trim().toUpperCase();

    if (taskChartAt && taskStationU && stationU === taskStationU) {
      const chartAtMs = new Date(taskChartAt).getTime();
      if (!Number.isNaN(chartAtMs)) {
        const formattedTime = DateTime.fromMillis(chartAtMs)
          .setZone('Asia/Kolkata')
          .toFormat('ccc, LLL d, h:mm a');
        const isReleased = Date.now() >= chartAtMs;
        return {
          label: isReleased
            ? `Chart released for ${displayName} (${formattedTime})`
            : `Chart prepares at ${formattedTime}`,
          isReleased,
          hasFutureChart: !isReleased,
          isSecondChart: false,
          formattedChartTime: formattedTime,
        };
      }
    }

    let meta: {
      chartOne: { time: string; dayOffset: number | null };
      chartTwo?: { time: string; dayOffset: number | null };
    } | null = null;

    if (this.chartTimeService) {
      try {
        meta = await this.chartTimeService.getChartMetaForTrainStation(
          trainNumber,
          stationCode,
        );
      } catch {
        // ignore & fallback
      }
    }

    if (
      (!meta || meta.chartOne.dayOffset == null) &&
      this.trainCompositionService
    ) {
      try {
        const liveMeta =
          await this.trainCompositionService.fetchSourceStationChartMeta({
            trainNumber,
            sourceStation: stationU,
            journeyDate: legJourneyDateStr ?? journeyDateStr,
          });
        if (liveMeta?.chartOneTime?.trim()) {
          meta = {
            chartOne: {
              time: liveMeta.chartOneTime.trim(),
              dayOffset: liveMeta.chartOneDayOffset ?? null,
            },
            ...(liveMeta.chartTwoTime?.trim()
              ? {
                  chartTwo: {
                    time: liveMeta.chartTwoTime.trim(),
                    dayOffset: liveMeta.chartTwoDayOffset ?? null,
                  },
                }
              : {}),
          };
        }
      } catch {
        // ignore & fallback
      }
    }

    if (meta) {
      const chartOneAnchor =
        meta.chartOne.dayOffset != null
          ? (trainStartDateStr ?? journeyDateStr)
          : (legJourneyDateStr ?? journeyDateStr);
      const chartOneFormatted = meta.chartOne?.time
        ? formatChartTimeIst(
            chartOneAnchor,
            meta.chartOne.time,
            meta.chartOne.dayOffset ?? 0,
          )
        : null;

      const chartTwoAnchor =
        meta.chartTwo?.dayOffset != null
          ? (trainStartDateStr ?? journeyDateStr)
          : (legJourneyDateStr ?? journeyDateStr);
      const chartTwoFormatted = meta.chartTwo?.time
        ? formatChartTimeIst(
            chartTwoAnchor,
            meta.chartTwo.time,
            meta.chartTwo.dayOffset ?? 0,
          )
        : null;

      if (chartOneFormatted?.isReleased) {
        if (chartTwoFormatted && !chartTwoFormatted.isReleased) {
          return {
            label: `Chart released for ${displayName} (${chartOneFormatted.formattedTime}) · Next chart prepares at ${chartTwoFormatted.formattedTime}`,
            isReleased: true,
            hasFutureChart: true,
            isSecondChart: true,
            formattedChartTime: chartTwoFormatted.formattedTime,
          };
        }
        const releasedTime = chartTwoFormatted?.isReleased
          ? chartTwoFormatted.formattedTime
          : chartOneFormatted.formattedTime;
        return {
          label: `Chart released for ${displayName} (${releasedTime})`,
          isReleased: true,
          hasFutureChart: false,
          isSecondChart: false,
          formattedChartTime: releasedTime,
        };
      }

      if (chartOneFormatted && !chartOneFormatted.isReleased) {
        return {
          label: `Chart prepares at ${chartOneFormatted.formattedTime}`,
          isReleased: false,
          hasFutureChart: true,
          isSecondChart: false,
          formattedChartTime: chartOneFormatted.formattedTime,
        };
      }
    }

    const chartingU = result?.chartPreparationDetails?.chartingStationCode
      ?.trim()
      .toUpperCase();
    if (
      result?.chartPreparationDetails?.firstChartCreationTime &&
      (!chartingU || chartingU === stationU)
    ) {
      const formatted = formatChartTimeIst(
        legJourneyDateStr ?? journeyDateStr,
        result.chartPreparationDetails.firstChartCreationTime,
        0,
      );
      if (formatted) {
        return {
          label: formatted.isReleased
            ? `Chart released for ${displayName} (${formatted.formattedTime})`
            : `Chart prepares at ${formatted.formattedTime}`,
          isReleased: formatted.isReleased,
          hasFutureChart: !formatted.isReleased,
          isSecondChart: false,
          formattedChartTime: formatted.formattedTime,
        };
      }
    }

    return {
      isReleased: false,
      hasFutureChart: false,
      isSecondChart: false,
    };
  }

  public extractJourneyLegCoverage(params: {
    fromStationCode: string;
    toStationCode: string;
    plan: BookingPlanItem[];
    stationScheduleList?: any[];
  }): JourneyLegCoverage[] {
    return extractJourneyLegCoverage(params);
  }

  /**
   * Build a tracked short link to /unsubscribe?r=<recipient>&t=<hmac token>.
   */
  private async createUnsubscribeShortLink(
    recipient: string,
    channel: 'email' | 'whatsapp',
  ): Promise<string | undefined> {
    if (!this.shortLinkService) return undefined;
    const trimmed = recipient?.trim();
    if (!trimmed) return undefined;
    try {
      return await this.shortLinkService.findOrCreateShortLink({
        url: buildUnsubscribeUrl(trimmed),
        payload: {
          type: 'unsubscribe_link',
          recipient: trimmed,
          channel,
        },
      });
    } catch {
      return undefined;
    }
  }

  /**
   * Build a tracked short-link to the search page pre-filled with the train + journey date.
   */
  private async createCheckTicketsShortLink(params: {
    trainNumber: string;
    journeyDateStr: string;
    channel: 'email' | 'whatsapp';
  }): Promise<string | undefined> {
    if (!this.shortLinkService) return undefined;
    try {
      const baseUrl = process.env.FRONTEND_URL || 'https://lastberth.com';
      const query = new URLSearchParams({ trainNo: params.trainNumber });
      if (params.journeyDateStr) query.set('date', params.journeyDateStr);
      const url = `${baseUrl}/search?${query.toString()}`;
      return await this.shortLinkService.createShortLink({
        url,
        payload: {
          type: 'chart_prepared_check_tickets',
          trainNumber: params.trainNumber,
          journeyDate: params.journeyDateStr,
          channel: params.channel,
        },
      });
    } catch {
      return undefined;
    }
  }

  async notifyChartPrepared(params: {
    email?: string | null;
    mobile?: string | null;
    trainNumber: string;
    trainName?: string | null;
    journeyDate: Date | string;
    chartPreparationText: string;
    journeyRequestId?: string | null;
    isPaid?: boolean;
    chartAt?: Date;
  }): Promise<NotificationResult> {
    const { email, mobile, trainNumber, trainName, journeyDate } = params;
    const out: NotificationResult = { emailSent: false, whatsappSent: false };

    try {
      if (!email?.trim() && !mobile?.trim()) return out;
      if (this.unsubscribeService) {
        if (email && (await this.unsubscribeService.isUnsubscribed(email))) {
          out.emailSuppressed = out.whatsappSuppressed = true;
          return out;
        }
        if (mobile && (await this.unsubscribeService.isUnsubscribed(mobile))) {
          out.emailSuppressed = out.whatsappSuppressed = true;
          return out;
        }
      }

      const journeyDateStr =
        journeyDate instanceof Date
          ? journeyDate.toISOString().slice(0, 10)
          : String(journeyDate).slice(0, 10);
      const journeyDateReadable = formatJourneyDateReadable(journeyDateStr);
      const trainLabel = [trainNumber, trainName].filter(Boolean).join(' ');

      const [emailCheckUrl, whatsappCheckUrl, emailUnsubUrl, mobileUnsubUrl] =
        await Promise.all([
          email?.trim()
            ? this.createCheckTicketsShortLink({
                trainNumber: trainNumber.trim(),
                journeyDateStr,
                channel: 'email',
              })
            : Promise.resolve(undefined),
          mobile?.trim()
            ? this.createCheckTicketsShortLink({
                trainNumber: trainNumber.trim(),
                journeyDateStr,
                channel: 'whatsapp',
              })
            : Promise.resolve(undefined),
          email?.trim()
            ? this.createUnsubscribeShortLink(email.trim(), 'email')
            : Promise.resolve(undefined),
          mobile?.trim()
            ? this.createUnsubscribeShortLink(mobile.trim(), 'whatsapp')
            : Promise.resolve(undefined),
        ]);
      const checkTicketsUrl = emailCheckUrl || whatsappCheckUrl;
      if (!checkTicketsUrl) {
        console.warn('notifyChartPrepared: no ShortLinkService; skipping send');
        return out;
      }

      const subject = `Chart prepared for ${trainLabel} on ${journeyDateReadable} — check tickets now`;

      const canSend = async (
        recipient: string,
        channel: 'email' | 'whatsapp',
      ) =>
        !this.deduplicationService ||
        this.deduplicationService.shouldSendNotification({
          recipient,
          channel,
          trainNumber,
          journeyDate,
          notificationType: 'chart_prepared_only',
          chartAt: params.chartAt,
        });
      if (email?.trim() && !(await canSend(email.trim(), 'email')))
        out.emailSuppressed = true;
      if (mobile?.trim() && !(await canSend(mobile.trim(), 'whatsapp')))
        out.whatsappSuppressed = true;
      if (email?.trim() && !out.emailSuppressed) {
        const html = renderChartPreparedNoDestinationEmailHtml({
          trainNumber,
          trainName,
          formattedDateTime: params.chartPreparationText,
          checkTicketsUrl,
          unsubscribeUrl: emailUnsubUrl,
        });
        out.emailSent = await this.sendEmail(email.trim(), subject, html, {
          skipFailureReport: true,
        });
        if (out.emailSent && this.deduplicationService) {
          await this.deduplicationService.recordNotificationSent({
            recipient: email.trim(),
            channel: 'email',
            trainNumber: trainNumber.trim(),
            journeyDate: journeyDateStr,
            notificationType: 'chart_prepared_only',
            chartAt: params.chartAt,
          });
        }
        if (!out.emailSent) {
          void this.sendAlertFailureReport({
            alertType: 'Chart Prepared Email',
            recipientEmail: email,
            trainNumber,
            trainName: trainName ?? undefined,
            fromStationCode: undefined,
            toStationCode: undefined,
            journeyDate,
            failureReason:
              'Chart prepared email send returned false (provider failure or missing key)',
            payload: { type: 'chart_prepared_only' },
          });
        }
      }

      if (mobile?.trim() && !out.whatsappSuppressed) {
        const text = buildChartPreparedNoDestinationWhatsAppText({
          trainNumber,
          trainName,
          formattedDateTime: params.chartPreparationText,
          checkTicketsUrl: whatsappCheckUrl || checkTicketsUrl,
        });
        // Matches MSG91 `chart_prepare`: {{1}} train, {{2}} chart time,
        // {{3}} check-tickets short code, {{4}} unsubscribe short code.
        out.whatsappSent = await this.sendWhatsApp(mobile.trim(), text, {
          templateName: 'chart_prepare',
          broadcastName: 'lastberth_chart_prepared_only',
          parameters: [
            { name: 'train_label', value: trainLabel },
            { name: 'chart_time', value: params.chartPreparationText },
            {
              name: 'check_code',
              value: toShortLinkCode(whatsappCheckUrl || checkTicketsUrl),
            },
            {
              name: 'unsubscribe_code',
              value: toShortLinkCode(mobileUnsubUrl),
            },
          ],
          skipFailureReport: true,
        });
        if (out.whatsappSent && this.deduplicationService) {
          await this.deduplicationService.recordNotificationSent({
            recipient: mobile.trim(),
            channel: 'whatsapp',
            trainNumber: trainNumber.trim(),
            journeyDate: journeyDateStr,
            notificationType: 'chart_prepared_only',
            chartAt: params.chartAt,
          });
        }
        if (!out.whatsappSent) {
          // WhatsApp failure: no email report (was sending spam)
        }
      }
      return out;
    } catch (err) {
      console.error('notifyChartPrepared failed', err);
      const errMessage =
        err instanceof Error ? err.stack || err.message : String(err);
      void this.sendAlertFailureReport({
        alertType: 'notifyChartPrepared Processing Exception',
        recipientEmail: email ?? undefined,
        recipientMobile: mobile ?? undefined,
        trainNumber,
        trainName: trainName ?? undefined,
        fromStationCode: undefined,
        toStationCode: undefined,
        journeyDate,
        failureReason: 'Unhandled exception inside notifyChartPrepared',
        logs: errMessage,
        payload: { type: 'chart_prepared_only' },
      });
      return out;
    }
  }

  /** Terminal check failure is not evidence that seats are unavailable. */
  async notifyCheckFailed(params: {
    email?: string | null;
    mobile?: string | null;
    task: Pick<
      ChartTimeAvailabilityTask,
      | 'trainNumber'
      | 'journeyDate'
      | 'chartAt'
      | 'fromStationCode'
      | 'toStationCode'
    >;
  }): Promise<NotificationResult> {
    const { task } = params;
    const out: NotificationResult = { emailSent: false, whatsappSent: false };
    const time = DateTime.fromJSDate(task.chartAt)
      .setZone('Asia/Kolkata')
      .toFormat('d LLL yyyy, h:mm a');
    const url = `https://lastberth.com/search?${new URLSearchParams({ trainNo: task.trainNumber, from: task.fromStationCode, to: task.toStationCode, date: task.journeyDate.toISOString().slice(0, 10) })}`;
    const text = `We couldn't complete your scheduled seat check for train ${task.trainNumber} (${task.fromStationCode} → ${task.toStationCode}) at ${time} IST. Seat availability is unconfirmed. Please check live availability: ${url}`;
    for (const channel of ['email', 'whatsapp'] as const) {
      const recipient = (
        channel === 'email' ? params.email : params.mobile
      )?.trim();
      if (!recipient) continue;
      const event = {
        recipient,
        channel,
        trainNumber: task.trainNumber,
        journeyDate: task.journeyDate,
        chartAt: task.chartAt,
        notificationType: 'check_failed' as const,
      };
      if (
        (await this.unsubscribeService?.isUnsubscribed(recipient)) ||
        (this.deduplicationService &&
          !(await this.deduplicationService.shouldSendNotification(event)))
      ) {
        out[`${channel}Suppressed`] = true;
        continue;
      }
      let checkSearchCode = 'N/A';
      if (channel === 'whatsapp' && this.shortLinkService) {
        try {
          checkSearchCode = toShortLinkCode(
            await this.shortLinkService.createSearchShortLink({
              from: task.fromStationCode,
              to: task.toStationCode,
              date: task.journeyDate.toISOString().slice(0, 10),
              trainNo: task.trainNumber,
              channel: 'whatsapp',
              recipient,
            }),
          );
        } catch {
          // Fall back to 'N/A'; provider fills missing slots the same way.
        }
      }
      // Matches MSG91 `check_failed_notice`: {{1}} train, {{2}} route,
      // {{3}} time, {{4}} search short code.
      const sent =
        channel === 'email'
          ? await this.sendEmail(
              recipient,
              `Chart alert check unsuccessful - Train ${task.trainNumber}`,
              `<p>${escapeHtml(text)}</p>`,
            )
          : await this.sendWhatsApp(recipient, text, {
              templateName: 'check_failed_notice',
              broadcastName: 'lastberth_check_failed',
              parameters: [
                { name: 'train', value: task.trainNumber },
                {
                  name: 'route',
                  value: `${task.fromStationCode} → ${task.toStationCode}`,
                },
                { name: 'time', value: time },
                { name: 'search_code', value: checkSearchCode },
              ],
              skipFailureReport: true,
            });
      out[`${channel}Sent`] = sent;
      if (sent) await this.deduplicationService?.recordNotificationSent(event);
    }
    return out;
  }

  /**
   * Fill in full station names for any `codes` the map is missing, from the
   * seeded station cache. Best-effort.
   */
  private async enrichStationNames(
    map: Map<string, string>,
    codes: string[],
  ): Promise<void> {
    const missing = codes
      .map((c) =>
        String(c ?? '')
          .trim()
          .toUpperCase(),
      )
      .filter((c) => c && !map.has(c));
    if (missing.length === 0) return;
    try {
      const names = await this.stationCache.namesForCodes(missing);
      for (const [code, name] of names) {
        if (name?.trim()) map.set(code, name.trim());
      }
    } catch (err) {
      console.warn(
        'station name enrichment failed',
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  private async seatsFoundPhoneCallNotice(params: {
    journeyRequestId?: string | null;
    chartAt?: Date;
  }): Promise<string | undefined> {
    const journeyRequestId = params.journeyRequestId?.trim();
    if (!journeyRequestId || !this.prisma) return undefined;
    try {
      const contact = await this.prisma.journeyMonitorContact.findUnique({
        where: { journeyRequestId },
        select: { phoneCallConsent: true },
      });
      if (!contact?.phoneCallConsent) return undefined;
      return phoneCallEmailNotice({
        fromPhone: this.bolnaFromPhone(),
        times: params.chartAt
          ? [`${formatChartAtDateTime(params.chartAt)} IST`]
          : [],
      });
    } catch (err) {
      this.logger.warn(
        `Seats-found call notice lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return undefined;
    }
  }

  private async maybePlaceSeatsFoundCall(params: {
    email?: string | null;
    mobile?: string | null;
    task: {
      trainNumber: string;
      trainName?: string | null;
      fromStationCode: string;
      journeyDate: Date | string;
      chartAt?: Date;
      journeyRequestId?: string | null;
      classCode?: string | null;
    };
    result: Service2CheckResult;
  }): Promise<void> {
    const mobile = params.mobile?.trim();
    const journeyRequestId = params.task.journeyRequestId?.trim();
    if (
      !mobile ||
      !journeyRequestId ||
      !this.prisma ||
      !this.bolnaCallService?.apiKey()
    ) {
      return;
    }

    try {
      const contact = await this.prisma.journeyMonitorContact.findUnique({
        where: { journeyRequestId },
        select: { phoneCallConsent: true },
      });
      if (!contact?.phoneCallConsent) return;

      if (this.deduplicationService) {
        const shouldCall =
          await this.deduplicationService.shouldSendNotification({
            recipient: mobile,
            channel: 'call',
            trainNumber: params.task.trainNumber,
            journeyDate: params.task.journeyDate,
            notificationType: 'seats_found',
            windowHours: 1,
            chartAt: params.task.chartAt,
          });
        if (!shouldCall) return;
      }

      const fromCode = params.task.fromStationCode.trim().toUpperCase();
      const stationNameMap = getStationNameMap(
        params.result.trainSchedule?.stationList,
      );
      await this.enrichStationNames(stationNameMap, [fromCode]);

      const user = await this.prisma.user.findFirst({
        where: {
          OR: [
            ...(params.email?.trim()
              ? [{ email: params.email.trim().toLowerCase() }]
              : []),
            { phone: mobile },
            { phone: mobile.replace(/\D/g, '') },
          ],
        },
        select: { name: true },
      });

      const placed = await this.bolnaCallService.placeCall({
        recipientPhone: mobile,
        userData: buildSeatsFoundCallUserData({
          userName: user?.name,
          trainName: params.task.trainName,
          trainNumber: params.task.trainNumber,
          journeyDate: params.task.journeyDate,
          boardingStation: stationNameMap.get(fromCode) ?? fromCode,
          classCode: params.task.classCode,
          result: params.result,
        }),
      });
      if (placed.queued) {
        await this.deduplicationService?.recordNotificationSent({
          recipient: mobile,
          channel: 'call',
          trainNumber: params.task.trainNumber,
          journeyDate: params.task.journeyDate,
          notificationType: 'seats_found',
          chartAt: params.task.chartAt,
        });
      }
    } catch (err) {
      this.logger.warn(
        `Seats-found call failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async notifyUser(params: {
    email?: string | null;
    mobile?: string | null;
    task: Pick<
      ChartTimeAvailabilityTask,
      | 'trainNumber'
      | 'trainName'
      | 'fromStationCode'
      | 'toStationCode'
      | 'journeyDate'
    > & {
      id?: string;
      chartAt?: Date;
      chartNumber?: number | null;
      trainStartDate?: Date | null;
      journeyRequestId?: string | null;
      stationCode?: string;
      classCode?: string | null;
    };
    result: Service2CheckResult;
    alternativeTrains?: BestTrainCandidateResult[];
    isFollowUpLeg?: boolean;
    refundInfo?: RefundInfo | null;
    isPaid?: boolean;
  }): Promise<NotificationResult> {
    const { email, mobile, task, result, isFollowUpLeg } = params;
    const refundInfo = params.refundInfo ?? null;
    const alternativeTrains = params.alternativeTrains?.slice(0, 5);
    const out: NotificationResult = { emailSent: false, whatsappSent: false };

    try {
      if (!email?.trim() && !mobile?.trim()) {
        return out;
      }
      if (this.unsubscribeService) {
        if (email && (await this.unsubscribeService.isUnsubscribed(email))) {
          out.emailSuppressed = out.whatsappSuppressed = true;
          return out;
        }
        if (mobile && (await this.unsubscribeService.isUnsubscribed(mobile))) {
          out.emailSuppressed = out.whatsappSuppressed = true;
          return out;
        }
      }
      if (result.status !== 'success') {
        return out;
      }
      if (isFollowUpLeg) {
        out.emailSuppressed = out.whatsappSuppressed = true;
        console.log(
          `[notification] Leg update notifications disabled; skipping for train ${task.trainNumber}`,
        );
        return out;
      }
      const hasTickets = hasBookablePlanForNotification(result);

      const emailUnsubscribeUrl = email?.trim()
        ? await this.createUnsubscribeShortLink(email.trim(), 'email')
        : undefined;
      const emailFooterUrl = emailUnsubscribeUrl;

      const trainLabel = [task.trainNumber, task.trainName]
        .filter(Boolean)
        .join(' ');
      const stationScheduleList = result.trainSchedule?.stationList;
      const stationNameMap = getStationNameMap(stationScheduleList);
      const plan = (result.bookingPlan ?? []).filter(isFilledPlanItem);
      const journeyDateStr =
        task.journeyDate instanceof Date
          ? task.journeyDate.toISOString().slice(0, 10)
          : String(task.journeyDate).slice(0, 10);
      const trainStartDateStr = resolveTrainStartDateStr({
        journeyDateStr,
        trainStartDate: task.trainStartDate,
        fromStationCode: task.fromStationCode,
        stationScheduleList,
      });

      const coverage = extractJourneyLegCoverage({
        fromStationCode: task.fromStationCode,
        toStationCode: task.toStationCode,
        plan,
        stationScheduleList,
      });

      await this.enrichStationNames(stationNameMap, [
        task.fromStationCode,
        task.toStationCode,
        ...(result.chartPreparationDetails?.chartingStationCode
          ? [result.chartPreparationDetails.chartingStationCode]
          : []),
        ...coverage.flatMap((c) => [c.fromCode, c.toCode]),
        ...plan.flatMap((p) =>
          String(p?.instruction ?? '')
            .split(' - ')
            .slice(0, 2),
        ),
      ]);

      let chartPreparationText: string | undefined;
      if (task.chartAt) {
        chartPreparationText = `Chart scheduled for ${DateTime.fromJSDate(new Date(task.chartAt)).setZone('Asia/Kolkata').toFormat('d LLL yyyy, h:mm a')} IST.`;
      } else if (result.chartPreparationDetails) {
        const chartingCode = result.chartPreparationDetails.chartingStationCode;
        const chartingName =
          stationNameMap.get(chartingCode.toUpperCase()) ?? chartingCode;
        const rawTime = result.chartPreparationDetails.firstChartCreationTime;
        const formatted = formatChartTimeIst(journeyDateStr, rawTime, 0);
        const timeDisplay = formatted ? formatted.formattedTime : rawTime;
        chartPreparationText = `Chart was prepared for ${chartingName} on ${timeDisplay} and we found some tickets.`;
      }
      const routeDisplay = `${task.fromStationCode} > ${task.toStationCode}`;
      const emailRouteDisplay = formatJourneyRoute(
        task.fromStationCode,
        task.toStationCode,
        stationNameMap,
        stationScheduleList,
      );
      const totalPrice = result.totalPrice ?? undefined;

      const journeyDateReadable = formatJourneyDateReadable(journeyDateStr);
      const journeyTimesLine = formatSegmentScheduleTimes(
        stationScheduleList,
        task.fromStationCode,
        task.toStationCode,
      );

      const hasAltTrains = Boolean(
        !hasTickets && alternativeTrains && alternativeTrains.length > 0,
      );
      const notificationType = hasTickets
        ? 'seats_found'
        : hasAltTrains
          ? 'alt_trains'
          : 'no_seats';
      const windowHours = notificationType === 'seats_found' ? 1 : 4;

      if (mobile?.trim()) {
        let shouldSendWhatsApp = true;
        if (this.deduplicationService) {
          shouldSendWhatsApp =
            await this.deduplicationService.shouldSendNotification({
              recipient: mobile.trim(),
              channel: 'whatsapp',
              trainNumber: task.trainNumber,
              journeyDate: task.journeyDate,
              notificationType,
              windowHours,
              chartAt: task.chartAt,
            });
        }

        if (!shouldSendWhatsApp) out.whatsappSuppressed = true;

        if (shouldSendWhatsApp) {
          let whatsappSearchUrl = `https://lastberth.com/search?from=${encodeURIComponent(task.fromStationCode)}&to=${encodeURIComponent(task.toStationCode)}&date=${encodeURIComponent(journeyDateStr)}&trainNo=${encodeURIComponent(task.trainNumber)}`;
          if (this.shortLinkService && mobile?.trim()) {
            try {
              whatsappSearchUrl =
                await this.shortLinkService.createSearchShortLink({
                  from: task.fromStationCode,
                  to: task.toStationCode,
                  date: journeyDateStr,
                  trainNo: task.trainNumber,
                  channel: 'whatsapp',
                  recipient: mobile.trim(),
                  metadata: {
                    journeyTaskId: task.id,
                    trainNumber: task.trainNumber,
                    notificationType,
                  },
                });
            } catch {
              // fallback
            }
          }

          let chartNumber: '1st' | '2nd' | null =
            task.chartAt && task.chartNumber == null
              ? null
              : task.chartNumber === 2
                ? '2nd'
                : '1st';
          let chartTimeRaw: string | undefined = task.chartAt
            ? DateTime.fromJSDate(new Date(task.chartAt))
                .setZone('Asia/Kolkata')
                .toFormat('h:mm a')
            : result.chartPreparationDetails?.firstChartCreationTime;

          if (!task.chartAt && this.chartTimeService) {
            try {
              const meta =
                await this.chartTimeService.getChartMetaForTrainStation(
                  task.trainNumber,
                  task.fromStationCode,
                );
              if (meta?.chartTwo?.time) {
                const chartTwoFormatted = formatChartTimeIst(
                  task.trainStartDate?.toISOString().slice(0, 10) ??
                    journeyDateStr,
                  meta.chartTwo.time,
                  meta.chartTwo.dayOffset ?? 0,
                );
                if (chartTwoFormatted?.isReleased) {
                  chartNumber = '2nd';
                  chartTimeRaw = meta.chartTwo.time;
                }
              }
              if (
                chartNumber === '1st' &&
                !chartTimeRaw &&
                meta?.chartOne?.time
              ) {
                chartTimeRaw = meta.chartOne.time;
              }
            } catch {
              // fallback
            }
          }

          const whatsAppText =
            isFollowUpLeg && hasTickets
              ? buildFollowUpLegWhatsAppText({
                  trainLabel,
                  routeDisplay,
                  journeyDateReadable,
                  plan,
                  stationNameMap,
                  stationScheduleList,
                  trainNumber: task.trainNumber,
                  chartPreparationText,
                })
              : hasTickets
                ? await buildWhatsAppSeatsFoundText({
                    trainLabel,
                    routeDisplay,
                    journeyDateReadable,
                    journeyDateStr,
                    trainNumber: task.trainNumber,
                    fromStationCode: task.fromStationCode,
                    toStationCode: task.toStationCode,
                    journeyTimesLine: journeyTimesLine || undefined,
                    chartPreparationText,
                    plan,
                    stationNameMap,
                    stationScheduleList,
                    result,
                    email: email || undefined,
                    mobile: mobile || undefined,
                    refundInfo,
                    chartNumber,
                    chartTime: chartTimeRaw,
                    getChartOpenInfoFn: (item) =>
                      this.getStationChartOpenTimeLabel({
                        trainNumber: task.trainNumber,
                        stationCode: item.fromCode,
                        stationName: item.fromName,
                        journeyDateStr,
                        trainStartDateStr,
                        legJourneyDateStr: journeyDateAtStation(
                          journeyDateStr,
                          task.fromStationCode,
                          item.fromCode,
                          stationScheduleList,
                        ),
                        taskChartAt: task.chartAt,
                        taskStationCode:
                          task.stationCode || task.fromStationCode,
                        result,
                      }),
                    createAlertShortLinkFn: (p) =>
                      this.shortLinkService
                        ? this.shortLinkService.createAlertShortLink(p)
                        : Promise.reject(
                            new Error('ShortLinkService unavailable'),
                          ),
                  })
                : buildNoSeatsWhatsAppText({
                    trainLabel,
                    routeDisplay,
                    journeyDateReadable,
                    alternativeTrains,
                    fromCode: task.fromStationCode,
                    toCode: task.toStationCode,
                    date: journeyDateStr,
                    searchUrl: whatsappSearchUrl,
                    refundInfo,
                    chartTime: chartTimeRaw,
                  });

          const templateName = hasTickets
            ? 'chart_alert_tickets_found'
            : 'chart_alert_no_ticket_found';
          const mobileUnsubUrl = mobile?.trim()
            ? await this.createUnsubscribeShortLink(mobile.trim(), 'whatsapp')
            : undefined;

          const classCodeExtracted =
            plan?.[0]?.instruction
              ?.match?.(/\b([123]A|3E|SL|2S|CC|EC)\b/i)?.[1]
              ?.toUpperCase() || 'SL';
          const statusExtracted =
            plan?.[0]?.instruction ||
            (hasTickets ? 'Available' : 'Waitlisted (Not Available)');
          const searchUrl = whatsappSearchUrl;

          let parameters: Array<{ name: string; value: string }>;

          if (templateName === 'chart_alert_tickets_found') {
            // Matches MSG91 body: {{1}} train line, {{2}} route + date,
            // {{3}} availability block, {{4}} ticket/booking block.
            parameters = [
              {
                name: 'train_line',
                value:
                  `${task.trainNumber} ${task.trainName || 'Express'}`.trim(),
              },
              {
                name: 'route_date',
                value: [
                  `${task.fromStationCode} → ${task.toStationCode}`,
                  journeyDateReadable,
                  journeyTimesLine?.trim(),
                ]
                  .filter(Boolean)
                  .join('\n'),
              },
              {
                name: 'availability',
                value: `Ticket 1 [${classCodeExtracted}] | ${statusExtracted}`,
              },
              {
                name: 'booking',
                value: `approx ₹${totalPrice ? String(totalPrice) : '0'} Book on IRCTC: https://www.irctc.co.in/nget/redirect`,
              },
            ];
          } else {
            // Matches MSG91 `chart_alert_no_ticket_found`: {{1}} train,
            // {{2}} route, {{3}} date, {{4}} search short code,
            // {{5}} unsubscribe short code.
            parameters = [
              { name: 'train_label', value: trainLabel },
              {
                name: 'route',
                value: `${task.fromStationCode} → ${task.toStationCode}`,
              },
              { name: 'journey_date', value: journeyDateReadable },
              { name: 'search_code', value: toShortLinkCode(searchUrl) },
              {
                name: 'unsubscribe_code',
                value: toShortLinkCode(mobileUnsubUrl),
              },
            ];
          }

          out.whatsappSent = await this.sendWhatsApp(
            mobile.trim(),
            whatsAppText,
            {
              templateName,
              broadcastName: 'lastberth_alert',
              parameters,
              skipFailureReport: true,
            },
          );

          if (out.whatsappSent && this.deduplicationService) {
            await this.deduplicationService.recordNotificationSent({
              recipient: mobile.trim(),
              channel: 'whatsapp',
              trainNumber: task.trainNumber,
              journeyDate: task.journeyDate,
              notificationType,
              chartAt: task.chartAt,
            });
          }

          if (!out.whatsappSent) {
            // WhatsApp failure: no email report
          }
        }
      }

      if (email?.trim()) {
        let shouldSendEmail = true;
        if (this.deduplicationService) {
          shouldSendEmail =
            await this.deduplicationService.shouldSendNotification({
              recipient: email.trim(),
              channel: 'email',
              trainNumber: task.trainNumber,
              journeyDate: task.journeyDate,
              notificationType,
              windowHours,
              chartAt: task.chartAt,
            });
        }

        if (!shouldSendEmail) out.emailSuppressed = true;

        if (shouldSendEmail) {
          const subject =
            isFollowUpLeg && hasTickets
              ? `Leg Update: Seats Available - ${task.trainNumber} (${task.fromStationCode} → ${task.toStationCode}) on ${journeyDateReadable}`
              : hasTickets
                ? `Seats Available - Train ${task.trainNumber} on ${journeyDateReadable}`
                : hasAltTrains
                  ? `Alternate Trains Available - Train ${task.trainNumber} (${task.fromStationCode} → ${task.toStationCode}) on ${journeyDateReadable}`
                  : `No Tickets Found - Train ${task.trainNumber} on ${journeyDateReadable}`;
          let emailSearchUrl = `https://lastberth.com/search?from=${encodeURIComponent(task.fromStationCode)}&to=${encodeURIComponent(task.toStationCode)}&date=${encodeURIComponent(journeyDateStr)}&trainNo=${encodeURIComponent(task.trainNumber)}`;
          if (this.shortLinkService && email?.trim()) {
            try {
              emailSearchUrl =
                await this.shortLinkService.createSearchShortLink({
                  from: task.fromStationCode,
                  to: task.toStationCode,
                  date: journeyDateStr,
                  trainNo: task.trainNumber,
                  channel: 'email',
                  recipient: email.trim(),
                  metadata: {
                    journeyTaskId: task.id,
                    trainNumber: task.trainNumber,
                    notificationType,
                  },
                });
            } catch {
              // fallback
            }
          }

          let html: string;
          if (isFollowUpLeg && hasTickets) {
            html = renderFollowUpLegEmailHtml({
              trainLabel,
              routeDisplay: emailRouteDisplay,
              journeyDateReadable,
              plan,
              stationNameMap,
              stationScheduleList,
              trainNumber: task.trainNumber,
              chartPreparationText,
              unsubscribeUrl: emailFooterUrl,
            });
          } else if (hasTickets) {
            const baseUrl = process.env.FRONTEND_URL || 'https://lastberth.com';
            const taskStationCode = task.stationCode || task.fromStationCode;
            const cardRowPromises = coverage.map(async (item) => {
              const fromCode = item.fromCode.trim().toUpperCase();
              const toCode = item.toCode.trim().toUpperCase();
              const fromName = stationNameMap.get(fromCode) ?? item.fromCode;
              const fallbackTimes =
                item.type === 'ticket'
                  ? { depTime: item.departureTime, arrTime: item.arrivalTime }
                  : undefined;
              const { depTime, arrTime } = resolveLegScheduleTimes(
                stationScheduleList,
                fromCode,
                toCode,
                fallbackTimes,
              );
              const timesLine = formatLegBoardingDestinationTimes(
                depTime,
                arrTime,
              );
              const legJourneyDate = journeyDateAtStation(
                journeyDateStr,
                task.fromStationCode,
                fromCode,
                stationScheduleList,
              );
              const chartOpenInfo = await this.getStationChartOpenTimeLabel({
                trainNumber: task.trainNumber,
                stationCode: fromCode,
                stationName: fromName,
                journeyDateStr,
                trainStartDateStr,
                legJourneyDateStr: legJourneyDate,
                taskChartAt: task.chartAt,
                taskStationCode,
                result,
              });

              if (item.type === 'ticket') {
                const segUrl = buildSegmentBookUrl(
                  task.trainNumber,
                  item.instruction,
                );
                const segmentRoute = formatSegmentRoute(
                  item.instruction,
                  stationNameMap,
                  stationScheduleList,
                  fallbackTimes,
                );
                const classTag = (
                  item.instruction.split(' - ')[2] ?? '3A'
                ).trim();
                const priceStr =
                  item.approxPrice != null
                    ? `₹${Number(item.approxPrice).toLocaleString('en-IN')}`
                    : '';
                const availStr = item.availability?.trim() || '';
                return renderSeatTicketCardHtml({
                  ticketIndex: item.ticketIndex,
                  classTag,
                  segmentRoute,
                  timesLine: timesLine || undefined,
                  chartStatusLabel: chartOpenInfo.isReleased
                    ? chartOpenInfo.label
                    : undefined,
                  availStr,
                  priceStr,
                  bookUrl: segUrl,
                });
              }

              const segDisplay = formatEndpointRoute(
                item.fromCode,
                item.toCode,
                stationNameMap,
                stationScheduleList,
              );
              let actionButtonHtml = '';
              if (chartOpenInfo.isReleased) {
                const alternateClassUrl = `${baseUrl}/search?from=${encodeURIComponent(item.fromCode)}&to=${encodeURIComponent(item.toCode)}&date=${encodeURIComponent(legJourneyDate)}&trainNo=${encodeURIComponent(task.trainNumber)}`;
                actionButtonHtml = `<a href="${alternateClassUrl}" style="display:inline-block; padding:10px 20px; border-radius:8px; background:#2563eb; color:#fff; font-size:13px; font-weight:600; text-decoration:none;">Check Alternate Class Tickets</a>`;
              } else {
                let alertUrl = `${baseUrl}/search?from=${encodeURIComponent(item.fromCode)}&to=${encodeURIComponent(item.toCode)}&date=${encodeURIComponent(legJourneyDate)}`;
                if (this.shortLinkService) {
                  try {
                    alertUrl = await this.shortLinkService.createAlertShortLink(
                      {
                        trainNumber: task.trainNumber,
                        trainName: result?.trainSchedule?.trainName,
                        fromStationCode: item.fromCode,
                        toStationCode: item.toCode,
                        journeyDate: legJourneyDate,
                        classCode: firstPlannedClassCode(result),
                        email: email || undefined,
                        mobile: mobile || undefined,
                      },
                    );
                  } catch {
                    // fallback
                  }
                }
                actionButtonHtml = `<a href="${alertUrl}" style="display:inline-block; padding:10px 20px; border-radius:8px; background:#f59e0b; color:#fff; font-size:13px; font-weight:600; text-decoration:none;">Get Ticket Alert</a>`;
              }

              return renderNoTicketLegCardHtml({
                segmentDisplay: segDisplay,
                timesLine: timesLine || undefined,
                chartLabel: chartOpenInfo.label,
                chartReleased: chartOpenInfo.isReleased,
                actionButtonHtml,
              });
            });

            const cardRows = (await Promise.all(cardRowPromises)).join('');
            const isPartialJourney =
              coverage.some((c) => c.type === 'ticket') &&
              coverage.some((c) => c.type === 'no_ticket');
            const partialJourneyNotice = isPartialJourney
              ? 'You can purchase multiple tickets and for journey ticket not available you can buy it on board from TTE based on realtime availability in the train'
              : undefined;

            html = renderSeatsFoundEmailHtml({
              cardRowsHtml: cardRows,
              totalPrice,
              trainLabel,
              routeDisplay: emailRouteDisplay,
              journeyDateReadable,
              journeyTimesLine,
              chartPreparationText,
              partialJourneyNotice,
              unsubscribeUrl: emailFooterUrl,
              refundInfo,
              phoneCallNotice: await this.seatsFoundPhoneCallNotice({
                journeyRequestId: task.journeyRequestId,
                chartAt: task.chartAt,
              }),
            });
          } else {
            html = renderNoSeatsEmailHtml({
              chartPreparationText,
              trainLabel,
              routeDisplay: emailRouteDisplay,
              journeyDateReadable,
              summary: result.summary,
              alternativeTrains,
              fromCode: task.fromStationCode,
              toCode: task.toStationCode,
              date: journeyDateStr,
              searchUrl: emailSearchUrl,
              unsubscribeUrl: emailFooterUrl,
              refundInfo,
            });
          }

          out.emailSent = await this.sendEmail(email.trim(), subject, html, {
            skipFailureReport: true,
          });

          if (out.emailSent && this.deduplicationService) {
            await this.deduplicationService.recordNotificationSent({
              recipient: email.trim(),
              channel: 'email',
              trainNumber: task.trainNumber,
              journeyDate: task.journeyDate,
              notificationType,
              chartAt: task.chartAt,
            });
          }

          if (!out.emailSent) {
            void this.sendAlertFailureReport({
              alertType: 'Email Seat Availability Alert',
              recipientEmail: email.trim(),
              recipientMobile: mobile?.trim() || undefined,
              trainNumber: task.trainNumber,
              trainName: task.trainName,
              fromStationCode: task.fromStationCode,
              toStationCode: task.toStationCode,
              journeyDate: task.journeyDate,
              failureReason:
                'Email alert sending failed (Resend API key missing or error)',
              logs: `Subject: ${subject}\nRoute: ${task.fromStationCode} -> ${task.toStationCode}\nStatus: ${result.status}`,
              payload: {
                task,
                subject,
                summary: result.summary,
                bookingPlan: plan,
              },
            });
          }
        }
      }
      if (hasTickets) {
        await this.maybePlaceSeatsFoundCall({
          email,
          mobile,
          task,
          result,
        });
      }
      return out;
    } catch (err) {
      const errMessage =
        err instanceof Error ? err.stack || err.message : String(err);
      void this.sendAlertFailureReport({
        alertType: 'notifyUser Processing Exception',
        recipientMobile: mobile || undefined,
        recipientEmail: email || undefined,
        trainNumber: task.trainNumber,
        trainName: task.trainName,
        fromStationCode: task.fromStationCode,
        toStationCode: task.toStationCode,
        journeyDate: task.journeyDate,
        failureReason: 'Unhandled exception inside notifyUser',
        logs: errMessage,
        payload: { task, result },
      });
      return out;
    }
  }

  async notifyUserAlternativeTrains(params: {
    email?: string | null;
    mobile?: string | null;
    originalTrainNumber: string;
    originalTrainName?: string | null;
    fromStationCode: string;
    toStationCode: string;
    journeyDate: Date | string;
    alternativeTrains: BestTrainCandidateResult[];
    journeyRequestId?: string | null;
    journeyTaskId?: string | null;
    isPaid?: boolean;
  }): Promise<{ emailSent: boolean; whatsappSent: boolean }> {
    const {
      email,
      mobile,
      originalTrainNumber,
      originalTrainName,
      fromStationCode,
      toStationCode,
      journeyDate,
    } = params;
    const alternativeTrains = params.alternativeTrains?.slice(0, 5);
    const out = { emailSent: false, whatsappSent: false };

    try {
      if (!email?.trim() && !mobile?.trim()) return out;
      if (!alternativeTrains || alternativeTrains.length === 0) return out;
      if (this.unsubscribeService) {
        if (email && (await this.unsubscribeService.isUnsubscribed(email))) {
          return out;
        }
        if (mobile && (await this.unsubscribeService.isUnsubscribed(mobile))) {
          return out;
        }
      }

      const emailUnsubscribeUrl = email?.trim()
        ? await this.createUnsubscribeShortLink(email.trim(), 'email')
        : undefined;
      const emailFooterUrl = emailUnsubscribeUrl;

      const journeyDateStr =
        journeyDate instanceof Date
          ? journeyDate.toISOString().slice(0, 10)
          : String(journeyDate).slice(0, 10);
      const journeyDateReadable = formatJourneyDateReadable(journeyDateStr);

      const stationNameMap = new Map<string, string>();
      await this.enrichStationNames(stationNameMap, [
        fromStationCode,
        toStationCode,
        ...alternativeTrains.flatMap((a) =>
          a.alternatePath.legs.flatMap((l) => [l.from, l.to]),
        ),
      ]);

      const fromName =
        stationNameMap.get(fromStationCode.toUpperCase()) ?? fromStationCode;
      const toName =
        stationNameMap.get(toStationCode.toUpperCase()) ?? toStationCode;
      const routeDisplay = `${fromStationCode} - ${fromName} → ${toStationCode} - ${toName}`;
      const originalTrainLabel = [originalTrainNumber, originalTrainName]
        .filter(Boolean)
        .join(' ');

      if (mobile?.trim()) {
        let shouldSendWhatsApp = true;
        if (this.deduplicationService) {
          shouldSendWhatsApp =
            await this.deduplicationService.shouldSendNotification({
              recipient: mobile.trim(),
              channel: 'whatsapp',
              trainNumber: originalTrainNumber,
              journeyDate,
              notificationType: 'alt_trains',
              windowHours: 2,
            });
        }

        if (shouldSendWhatsApp) {
          const whatsAppText = buildAlternativeTrainsWhatsAppText({
            originalTrainLabel,
            routeDisplay,
            journeyDateReadable,
            journeyDateStr,
            fromStationCode,
            toStationCode,
            alternativeTrains,
            stationNameMap,
          });
          // Matches MSG91 `ticket_not_found_alternate`: {{1}} original
          // train, {{2}} route, {{3}} top alt train, {{4}} dep, {{5}} arr,
          // {{6}} duration, {{7}} availability, {{8}} class, {{9}} alert
          // short code, {{10}} date.
          const topAlt = alternativeTrains[0];
          const topTrain = topAlt.train;
          const topLeg = topAlt.alternatePath.legs.find(
            (l) => l.segmentKind === 'confirmed',
          );
          const altClass = topLeg?.travelClass ?? '3A';
          const altAvail =
            topLeg?.availabilityDisplayName ||
            topLeg?.railDataStatus ||
            'Available';
          const durMinutes =
            topTrain.duration ?? topLeg?.durationMinutes ?? null;
          let altAlertCode = 'N/A';
          if (this.shortLinkService && mobile?.trim()) {
            try {
              altAlertCode = toShortLinkCode(
                await this.shortLinkService.createAlertShortLink({
                  trainNumber: topTrain.trainNumber,
                  trainName: topTrain.trainName,
                  fromStationCode,
                  toStationCode,
                  journeyDate: journeyDateStr,
                  classCode: altClass,
                  mobile: mobile.trim(),
                }),
              );
            } catch {
              // Fall back to 'N/A'; provider fills missing slots the same way.
            }
          }
          const altTemplateName = 'ticket_not_found_alternate';
          const altParameters = [
            { name: 'original_train', value: originalTrainLabel },
            { name: 'route', value: routeDisplay },
            {
              name: 'alt_train',
              value: [topTrain.trainNumber, topTrain.trainName]
                .filter(Boolean)
                .join(' - '),
            },
            {
              name: 'departure',
              value: topTrain.departureTime || topLeg?.departureTime || 'N/A',
            },
            {
              name: 'arrival',
              value: topTrain.arrivalTime || topLeg?.arrivalTime || 'N/A',
            },
            {
              name: 'duration',
              value:
                durMinutes != null
                  ? `${Math.floor(durMinutes / 60)}h ${durMinutes % 60}m`
                  : 'N/A',
            },
            { name: 'availability', value: altAvail },
            { name: 'class_code', value: altClass },
            { name: 'alert_code', value: altAlertCode },
            { name: 'journey_date', value: journeyDateReadable },
          ];

          out.whatsappSent = await this.sendWhatsApp(
            mobile.trim(),
            whatsAppText,
            {
              templateName: altTemplateName,
              broadcastName: 'lastberth_alt_alert',
              parameters: altParameters,
              skipFailureReport: true,
            },
          );

          if (out.whatsappSent && this.deduplicationService) {
            void this.deduplicationService.recordNotificationSent({
              recipient: mobile.trim(),
              channel: 'whatsapp',
              trainNumber: originalTrainNumber,
              journeyDate,
              notificationType: 'alt_trains',
            });
          }

          if (!out.whatsappSent) {
            // WhatsApp failure: no email report
          }
        }
      }

      if (email?.trim()) {
        let shouldSendEmail = true;
        if (this.deduplicationService) {
          shouldSendEmail =
            await this.deduplicationService.shouldSendNotification({
              recipient: email.trim(),
              channel: 'email',
              trainNumber: originalTrainNumber,
              journeyDate,
              notificationType: 'alt_trains',
              windowHours: 2,
            });
        }

        if (shouldSendEmail) {
          const subject = `Alternative Trains Available - ${fromStationCode} to ${toStationCode} on ${journeyDateReadable}`;
          const html = renderAlternativeTrainsEmailHtml({
            originalTrainLabel,
            routeDisplay,
            journeyDateReadable,
            journeyDateStr,
            fromStationCode,
            toStationCode,
            alternativeTrains,
            stationNameMap,
            unsubscribeUrl: emailFooterUrl,
          });
          out.emailSent = await this.sendEmail(email.trim(), subject, html, {
            skipFailureReport: true,
          });

          if (out.emailSent && this.deduplicationService) {
            void this.deduplicationService.recordNotificationSent({
              recipient: email.trim(),
              channel: 'email',
              trainNumber: originalTrainNumber,
              journeyDate,
              notificationType: 'alt_trains',
            });
          }

          if (!out.emailSent) {
            void this.sendAlertFailureReport({
              alertType: 'Email Alternative Trains Alert',
              recipientEmail: email.trim(),
              recipientMobile: mobile?.trim() || undefined,
              trainNumber: originalTrainNumber,
              trainName: originalTrainName,
              fromStationCode,
              toStationCode,
              journeyDate,
              failureReason: 'Email alternative trains alert failed to send',
              logs: `Subject: ${subject}`,
              payload: {
                originalTrainNumber,
                fromStationCode,
                toStationCode,
                journeyDate,
                subject,
              },
            });
          }
        }
      }

      return out;
    } catch (err) {
      const errMessage =
        err instanceof Error ? err.stack || err.message : String(err);
      void this.sendAlertFailureReport({
        alertType: 'notifyUserAlternativeTrains Exception',
        recipientMobile: mobile || undefined,
        recipientEmail: email || undefined,
        trainNumber: originalTrainNumber,
        trainName: originalTrainName,
        fromStationCode,
        toStationCode,
        journeyDate,
        failureReason: 'Unhandled exception inside notifyUserAlternativeTrains',
        logs: errMessage,
        payload: {
          originalTrainNumber,
          fromStationCode,
          toStationCode,
          journeyDate,
        },
      });
      return out;
    }
  }
}
