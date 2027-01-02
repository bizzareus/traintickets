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
import { IrctcService, type ScheduleStation } from '../irctc/irctc.service';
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
  formatJourneyDateReadable,
  buildChartVacancyUrl,
  buildSegmentBookUrl,
  formatSegmentRoute,
  formatEndpointRoute,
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
  renderChartAlertConfirmationEmailHtml,
  chartScheduleTimesWithIst,
  formatChartAtDateTime,
  type ChartAlertConfirmationParams,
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
  COACH_DETAILS_UNAVAILABLE,
  formatCoachDetails,
  hasRequiredCallDetails,
  phoneCallEmailNotice,
} from './bolna-call.helpers';
import { NotificationUnsubscribeService } from './notification-unsubscribe.service';
import { posthog } from '../instrument';
import { METRIC } from '../common/metric-names';

const RESEND_FROM =
  process.env.RESEND_FROM ||
  'LastBerth Notifications <notification@lastberth.com>';
export const DEFAULT_MONITORING_ADMIN_EMAIL = 'me@kartikarora.in';

/** Normalize mobile to E.164 (e.g. 919876543210). */
export function toE164(mobile: string): string {
  return normalizeE164Mobile(mobile);
}

export type { JourneyLegCoverage };

export type NotificationResult = {
  emailSent: boolean;
  emailSuppressed?: boolean;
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
    private readonly deduplicationService?: NotificationDeduplicationService,
    @Optional()
    private readonly unsubscribeService?: NotificationUnsubscribeService,
    @Optional()
    private readonly prisma?: PrismaService,
    @Optional()
    private readonly trainCompositionService?: TrainCompositionService,
    @Optional()
    private readonly bolnaCallService?: BolnaCallService,
    @Optional()
    private readonly irctcService?: IrctcService,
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
  }): Promise<{ emailSent: boolean }> {
    let emailSent = false;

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

    return { emailSent };
  }

  async sendChartAlertConfirmation(
    params: ChartAlertConfirmationParams,
  ): Promise<{ emailSent: boolean }> {
    let emailSent = false;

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

    return { emailSent };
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
    kind?: 'CHART_ALERT' | 'SEARCH_CREDITS';
    email: string;
    phone?: string | null;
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

    const contact = params.email.trim() || params.phone?.trim() || 'unknown';
    const subject =
      params.kind === 'SEARCH_CREDITS'
        ? `[LastBerth] Credits refund requested — ${contact}`
        : `[LastBerth] Refund requested — ${params.trainNumber} (${params.journeyDate})`;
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
            label: `Chart released for ${displayName} (${chartOneFormatted.formattedTime})\nNext chart prepares at ${chartTwoFormatted.formattedTime}`,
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
    channel: 'email',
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
   * Build a tracked short link to the chart vacancy layout, prefilled with
   * train number, journey date, and boarding station.
   */
  private async createChartVacancyShortLink(params: {
    trainNumber: string;
    journeyDateStr: string;
    fromStationCode: string;
    toStationCode?: string | null;
    channel: 'email';
    recipient?: string;
  }): Promise<string> {
    const url = buildChartVacancyUrl({
      trainNumber: params.trainNumber,
      journeyDate: params.journeyDateStr,
      fromStationCode: params.fromStationCode,
      toStationCode: params.toStationCode,
      baseUrl: process.env.FRONTEND_URL || 'https://lastberth.com',
    });
    if (!this.shortLinkService) return url;
    try {
      return await this.shortLinkService.findOrCreateShortLink({
        url,
        payload: {
          type: 'chart_vacancy_layout',
          trainNumber: params.trainNumber,
          journeyDate: params.journeyDateStr,
          fromStationCode: params.fromStationCode,
          toStationCode: params.toStationCode ?? undefined,
          channel: params.channel,
          recipient: params.recipient,
        },
      });
    } catch {
      return url;
    }
  }

  /**
   * Build a tracked short-link to the search page pre-filled with the train + journey date.
   */
  private async createCheckTicketsShortLink(params: {
    trainNumber: string;
    journeyDateStr: string;
    channel: 'email';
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
    fromStationCode?: string | null;
  }): Promise<NotificationResult> {
    const { email, mobile, trainNumber, trainName, journeyDate } = params;
    const out: NotificationResult = { emailSent: false };

    try {
      if (!email?.trim()) return out;
      if (
        this.unsubscribeService &&
        (await this.unsubscribeService.isUnsubscribed(email))
      ) {
        out.emailSuppressed = true;
        return out;
      }

      const journeyDateStr =
        journeyDate instanceof Date
          ? journeyDate.toISOString().slice(0, 10)
          : String(journeyDate).slice(0, 10);
      const journeyDateReadable = formatJourneyDateReadable(journeyDateStr);
      const trainLabel = [trainNumber, trainName].filter(Boolean).join(' ');

      const [checkTicketsUrl, emailUnsubUrl] = await Promise.all([
        this.createCheckTicketsShortLink({
          trainNumber: trainNumber.trim(),
          journeyDateStr,
          channel: 'email',
        }),
        this.createUnsubscribeShortLink(email.trim(), 'email'),
      ]);
      if (!checkTicketsUrl) {
        console.warn('notifyChartPrepared: no ShortLinkService; skipping send');
        return out;
      }

      const subject = `Chart prepared for ${trainLabel} on ${journeyDateReadable} — check tickets now`;

      if (
        this.deduplicationService &&
        !(await this.deduplicationService.shouldSendNotification({
          recipient: email.trim(),
          channel: 'email',
          trainNumber,
          journeyDate,
          notificationType: 'chart_prepared_only',
          chartAt: params.chartAt,
        }))
      ) {
        out.emailSuppressed = true;
        return out;
      }

      const fromStationCode = params.fromStationCode?.trim();
      const chartVacancyUrl = fromStationCode
        ? await this.createChartVacancyShortLink({
            trainNumber: trainNumber.trim(),
            journeyDateStr,
            fromStationCode,
            channel: 'email',
            recipient: email.trim(),
          })
        : undefined;

      const html = renderChartPreparedNoDestinationEmailHtml({
        trainNumber,
        trainName,
        formattedDateTime: params.chartPreparationText,
        checkTicketsUrl,
        chartVacancyUrl,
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
    const out: NotificationResult = { emailSent: false };
    const recipient = params.email?.trim();
    if (!recipient) return out;
    const time = DateTime.fromJSDate(task.chartAt)
      .setZone('Asia/Kolkata')
      .toFormat('d LLL yyyy, h:mm a');
    const url = `https://lastberth.com/search?${new URLSearchParams({ trainNo: task.trainNumber, from: task.fromStationCode, to: task.toStationCode, date: task.journeyDate.toISOString().slice(0, 10) })}`;
    const text = `We couldn't complete your scheduled seat check for train ${task.trainNumber} (${task.fromStationCode} → ${task.toStationCode}) at ${time} IST. Seat availability is unconfirmed. Please check live availability: ${url}`;
    const event = {
      recipient,
      channel: 'email' as const,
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
      out.emailSuppressed = true;
      return out;
    }
    out.emailSent = await this.sendEmail(
      recipient,
      `Chart alert check unsuccessful - Train ${task.trainNumber}`,
      `<p>${escapeHtml(text)}</p>`,
    );
    if (out.emailSent)
      await this.deduplicationService?.recordNotificationSent(event);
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

  private async loadCoachDetailsForCall(params: {
    trainNumber: string;
    boardingStation: string;
    journeyDateStr: string;
    trainStartDate?: Date | null;
    stationScheduleList?: ScheduleStation[];
    classCode: string;
    result: Service2CheckResult;
  }): Promise<string> {
    const fromResult = formatCoachDetails({
      classCode: params.classCode,
      coaches: params.result.composition?.cdd,
      vbd: params.result.vacantBerth?.vbd,
      structuredSeats: params.result.structuredSeats,
    });
    if (
      fromResult !== COACH_DETAILS_UNAVAILABLE ||
      !this.trainCompositionService
    ) {
      return fromResult;
    }

    try {
      const trainStartDateStr = resolveTrainStartDateStr({
        journeyDateStr: params.journeyDateStr,
        trainStartDate: params.trainStartDate,
        fromStationCode: params.boardingStation,
        stationScheduleList: params.stationScheduleList,
      });
      const composition = await this.trainCompositionService.fetchForBoarding({
        trainNo: params.trainNumber,
        jDate: trainStartDateStr,
        boardingStation: params.boardingStation,
      });
      const coaches = composition.cdd ?? [];
      const classCode = params.classCode.trim().toUpperCase();
      const vacantCoaches = coaches
        .filter(
          (coach) =>
            coach.vacantBerths > 0 &&
            (classCode === 'ANY' ||
              !classCode ||
              coach.classCode.trim().toUpperCase() === classCode),
        )
        .slice(0, 4);

      const vbd: unknown[] = [];
      const irctc = this.irctcService;
      if (irctc && vacantCoaches.length > 0) {
        const remoteStation =
          composition.remote?.trim() || params.boardingStation;
        const trainSourceStation =
          composition.from?.trim() || params.boardingStation;
        const settled = await Promise.allSettled(
          vacantCoaches.map((coach) =>
            irctc.getCoachComposition({
              trainNo: params.trainNumber,
              boardingStation: params.boardingStation,
              remoteStation,
              trainSourceStation,
              jDate: trainStartDateStr,
              coach: coach.coachName,
              cls: coach.classCode,
            }),
          ),
        );
        for (const item of settled) {
          if (item.status === 'fulfilled') vbd.push(item.value);
        }
      }
      return formatCoachDetails({ classCode, coaches, vbd });
    } catch (err) {
      this.logger.warn(
        `Coach details lookup failed for train ${params.trainNumber}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return fromResult;
    }
  }

  private async maybePlaceSeatsFoundCall(params: {
    email?: string | null;
    mobile?: string | null;
    task: {
      trainNumber: string;
      trainName?: string | null;
      fromStationCode: string;
      toStationCode?: string | null;
      journeyDate: Date | string;
      chartAt?: Date;
      chartNumber?: number | null;
      trainStartDate?: Date | null;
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
      const toCode = params.task.toStationCode?.trim().toUpperCase() ?? '';
      const stationNameMap = getStationNameMap(
        params.result.trainSchedule?.stationList,
      );
      await this.enrichStationNames(
        stationNameMap,
        [fromCode, toCode].filter(Boolean),
      );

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

      const travelClass =
        firstPlannedClassCode(params.result) ||
        params.task.classCode?.trim().toUpperCase() ||
        'ANY';
      const journeyDateStr =
        params.task.journeyDate instanceof Date
          ? params.task.journeyDate.toISOString().slice(0, 10)
          : String(params.task.journeyDate).slice(0, 10);
      const coachDetails = await this.loadCoachDetailsForCall({
        trainNumber: params.task.trainNumber,
        boardingStation: fromCode,
        journeyDateStr,
        trainStartDate: params.task.trainStartDate,
        stationScheduleList: params.result.trainSchedule?.stationList,
        classCode: travelClass,
        result: params.result,
      });
      const userData = buildSeatsFoundCallUserData({
        userName: user?.name,
        trainName: params.task.trainName,
        trainNumber: params.task.trainNumber,
        journeyDate: params.task.journeyDate,
        boardingStation: stationNameMap.get(fromCode) ?? fromCode,
        destinationStation: toCode
          ? (stationNameMap.get(toCode) ?? toCode)
          : '',
        classCode: params.task.classCode,
        chartNumber: params.task.chartNumber,
        coachDetails,
        result: params.result,
      });
      if (!hasRequiredCallDetails(userData)) {
        this.logger.warn(
          `Skipping seats-found call for train ${params.task.trainNumber}: required call details are missing`,
        );
        return;
      }

      const placed = await this.bolnaCallService.placeCall({
        recipientPhone: mobile,
        userData,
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
    const out: NotificationResult = { emailSent: false };

    try {
      if (!email?.trim() && !mobile?.trim()) {
        return out;
      }
      if (
        email &&
        this.unsubscribeService &&
        (await this.unsubscribeService.isUnsubscribed(email))
      ) {
        out.emailSuppressed = true;
        return out;
      }
      if (result.status !== 'success') {
        return out;
      }
      if (isFollowUpLeg) {
        out.emailSuppressed = true;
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
      const emailRouteDisplay = formatJourneyRoute(
        task.fromStationCode,
        task.toStationCode,
        stationNameMap,
        stationScheduleList,
      );
      const totalPrice = result.totalPrice ?? undefined;

      const journeyDateReadable = formatJourneyDateReadable(journeyDateStr);

      const hasAltTrains = Boolean(
        !hasTickets && alternativeTrains && alternativeTrains.length > 0,
      );
      const notificationType = hasTickets
        ? 'seats_found'
        : hasAltTrains
          ? 'alt_trains'
          : 'no_seats';
      const windowHours = notificationType === 'seats_found' ? 1 : 4;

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

          const chartVacancyUrl = await this.createChartVacancyShortLink({
            trainNumber: task.trainNumber,
            journeyDateStr,
            fromStationCode: task.fromStationCode,
            toStationCode: task.toStationCode,
            channel: 'email',
            recipient: email.trim(),
          });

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
              chartVacancyUrl,
            });
          } else if (hasTickets) {
            const baseUrl = process.env.FRONTEND_URL || 'https://lastberth.com';
            const taskStationCode = task.stationCode || task.fromStationCode;
            const cardRowPromises = coverage.map(async (item) => {
              const fromCode = item.fromCode.trim().toUpperCase();
              const fromName = stationNameMap.get(fromCode) ?? item.fromCode;
              const fallbackTimes =
                item.type === 'ticket'
                  ? { depTime: item.departureTime, arrTime: item.arrivalTime }
                  : undefined;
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
              chartPreparationText,
              partialJourneyNotice,
              unsubscribeUrl: emailFooterUrl,
              refundInfo,
              phoneCallNotice: await this.seatsFoundPhoneCallNotice({
                journeyRequestId: task.journeyRequestId,
                chartAt: task.chartAt,
              }),
              chartVacancyUrl,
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
              trainNumber: task.trainNumber,
              email,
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
  }): Promise<{ emailSent: boolean }> {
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
    const out = { emailSent: false };

    try {
      if (!email?.trim()) return out;
      if (!alternativeTrains || alternativeTrains.length === 0) return out;
      if (
        this.unsubscribeService &&
        (await this.unsubscribeService.isUnsubscribed(email))
      ) {
        return out;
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
