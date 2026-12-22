import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, type ChartTimeAvailabilityTask } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ChartTimeService } from '../chart-time/chart-time.service';
import {
  IrctcService,
  type TrainScheduleResponse,
} from '../irctc/irctc.service';
import { TrainCompositionService } from '../train-composition/train-composition.service';
import {
  Service2Service,
  isFilledPlanItem,
  type Service2CheckResult,
  type BookingPlanItem,
  type StructuredSeat,
} from '../service2/service2.service';
import {
  NotificationService,
  toE164,
  type JourneyLegCoverage,
} from '../notification/notification.service';
import { toIstYmd } from '../common/date.utils';
import { isPrismaUniqueViolation } from '../common/prisma-errors';
import { journeyMonitorContactData } from './phone-call-consent';
import { AlternativeSearchTaskService } from './alternative-search-task.service';
import {
  BookingV2Service,
  type FindAlternatePathsResult,
} from '../booking-v2/booking-v2.service';
import { DateTime } from 'luxon';
import {
  getTrainDoesNotRunOnDateError,
  parseJourneyYmdForValidation,
} from '../common/train-run-day.validation';
import {
  hasBookablePlanForNotification,
  isEndToEndJourneyConfirmed,
  ordinalEnglish,
  type RefundInfo,
} from '../notification/notification.helpers';
import { ChartAlertRefundsService } from '../chart-alert-payments/chart-alert-refunds.service';
import type { AdminMonitoringPaymentDetails } from '../notification/templates';
import {
  buildChartTaskSchedule,
  requirePinnedChartTime,
  type PinnedChartTime,
} from './chart-task-schedule';
import {
  NOTIFICATION_RETRY_INTERVAL_MS,
  notificationAttemptLimit,
  notificationTerminalStatuses,
  notificationTaskUpdate,
} from '../notification/notification-task-state';

const MAX_CHART_TASK_ATTEMPTS = 3;
const DEFAULT_CHART_TASK_CONCURRENCY = 2;
const DEFAULT_CHART_TASK_DEADLINE_SECONDS = 240;

function boundedEnvInt(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
}

type ChartTaskClaim = {
  id: string;
  retry_count: number;
  lease_version: number;
  to_station_code?: string;
};

export type JourneyValidationError = {
  code: string;
  message: string;
  runningDayNames?: string[];
  nextRunDate?: string | null;
  nextRunDayAndDate?: string | null;
  requestedJourneyDate?: string;
};

export type JourneyValidContext = {
  schedule: TrainScheduleResponse;
  fromCode: string;
  toCode: string;
  trainNumber: string;
  stationsToProcess: string[];
  jYmd: string;
  trainStartDate: string;
};

export type JourneyValidationResult =
  | { valid: true; context: JourneyValidContext }
  | { valid: false; errors: JourneyValidationError[] };

function stationDayCount(station: unknown): number {
  if (station == null || typeof station !== 'object') return 1;
  const dayCount = (station as { dayCount?: unknown }).dayCount;
  if (typeof dayCount === 'number' && Number.isFinite(dayCount)) {
    return dayCount;
  }
  if (typeof dayCount === 'string') {
    const parsed = parseInt(dayCount.trim(), 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  }
  return 1;
}

function retryDelayMsForAttempt(attemptNumber: number): number {
  return attemptNumber <= 1 ? 5 * 60_000 : 15 * 60_000;
}

function chartTaskFailureText(payload: unknown): string {
  if (payload == null) return '';
  if (typeof payload === 'string') return payload;
  if (payload instanceof Error) return payload.message;
  try {
    return JSON.stringify(payload);
  } catch {
    return '[unserializable failure payload]';
  }
}

function isTaskChartTimePassed(task: ChartTimeAvailabilityTask): boolean {
  const now = new Date();

  if (task.chartAt && now.getTime() >= task.chartAt.getTime()) {
    return true;
  }

  if (task.nextRunAt && now.getTime() >= task.nextRunAt.getTime()) {
    return true;
  }

  const todayIstStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
  }).format(now);
  const journeyDateStr = toIstYmd(task.journeyDate);

  return journeyDateStr < todayIstStr;
}

function buildFallbackTrainScheduleFromAlt(
  alt: FindAlternatePathsResult,
  trainName?: string | null,
): TrainScheduleResponse | undefined {
  const stationMap = new Map<
    string,
    {
      stationCode: string;
      stationName: string;
      departureTime?: string;
      arrivalTime?: string;
      dayCount?: number;
    }
  >();

  const ensureStation = (rawCode: string) => {
    const code = String(rawCode ?? '')
      .trim()
      .toUpperCase();
    if (!code) return undefined;
    let entry = stationMap.get(code);
    if (!entry) {
      entry = {
        stationCode: code,
        stationName: alt.stationNameMap?.[code] || code,
      };
      stationMap.set(code, entry);
    }
    return entry;
  };

  for (const code of alt.stationCodesOnRoute ?? []) {
    ensureStation(code);
  }
  for (const leg of alt.legs ?? []) {
    const fromEntry = ensureStation(leg.from);
    if (fromEntry) {
      if (leg.departureTime && !fromEntry.departureTime) {
        fromEntry.departureTime = leg.departureTime;
      }
      if (leg.dayOffset != null && fromEntry.dayCount == null) {
        fromEntry.dayCount = leg.dayOffset + 1;
      }
    }
    const toEntry = ensureStation(leg.to);
    if (toEntry && leg.arrivalTime && !toEntry.arrivalTime) {
      toEntry.arrivalTime = leg.arrivalTime;
    }
  }

  const stationList = Array.from(stationMap.values());
  if (stationList.length === 0) return undefined;
  return {
    trainNumber: alt.trainNumber ?? '',
    trainName: trainName ?? '',
    stationFrom: stationList[0].stationCode,
    stationTo: stationList[stationList.length - 1].stationCode,
    stationList,
  };
}

/**
 * Map a Search-Route alternate-paths result onto the Service2CheckResult shape the
 * alert task and notification already consume, so the seat alert can run on the
 * same engine the homepage uses (ConfirmTkt availability + IRCTC schedule).
 * Confirmed legs become the booking plan (one filled slot per route leg, `{}` for
 * a non-bookable hop).
 */
function alternatePathsToCheckResult(
  alt: FindAlternatePathsResult,
  options?: {
    isChartTimePassed?: boolean;
    trainSchedule?: TrainScheduleResponse | null;
    trainName?: string | null;
  },
): Service2CheckResult {
  const confirmedLegs = alt.legs.filter((l) => l.segmentKind === 'confirmed');
  const resolvedSchedule =
    options?.trainSchedule ??
    buildFallbackTrainScheduleFromAlt(alt, options?.trainName);

  if (confirmedLegs.length === 0) {
    const hasProbeFailures = alt.debugLog?.some((line) =>
      /Availability request fail/i.test(line),
    );

    if (hasProbeFailures) {
      return {
        status: 'failed',
        vacantBerth: { vbd: [], error: null },
        chartStatus: {
          kind: 'chart_error',
          error: 'Availability API request failed for route probes',
        },
        debugLog: alt.debugLog,
      };
    }

    if (options?.isChartTimePassed) {
      return {
        status: 'success',
        vacantBerth: { vbd: [], error: null },
        chartStatus: {
          kind: 'chart_prepared_no_vacant_berths',
          message: 'Chart is prepared, but no confirmed seats are available.',
        },
        ...(resolvedSchedule ? { trainSchedule: resolvedSchedule } : {}),
        debugLog: alt.debugLog,
      };
    }

    return {
      status: 'failed',
      vacantBerth: { vbd: [], error: null },
      chartStatus: ((alt as Record<string, unknown>).chartStatus as
        Service2CheckResult['chartStatus'] | undefined) ?? {
        kind: 'not_prepared_yet' as const,
        message: 'Confirmed seats not available yet',
      },
      debugLog: alt.debugLog,
    };
  }

  const plan: BookingPlanItem[] = alt.legs.map((l) =>
    l.segmentKind === 'confirmed'
      ? {
          instruction: `${l.from} - ${l.to} - ${l.travelClass ?? ''}`.trim(),
          approx_price: l.fare ?? 0,
          availability:
            l.availabilityDisplayName ||
            l.railDataStatus ||
            l.availablityStatus ||
            undefined,
          ...(l.departureTime ? { departureTime: l.departureTime } : {}),
          ...(l.arrivalTime ? { arrivalTime: l.arrivalTime } : {}),
        }
      : ({} as BookingPlanItem),
  );

  const seats: StructuredSeat[] = confirmedLegs.map((l) => ({
    coach: '',
    berth: '',
    class: l.travelClass ?? '',
    seat: '',
    from: l.from,
    to: l.to,
  }));

  const fullyConfirmed =
    alt.isComplete && alt.legs.every((l) => l.segmentKind === 'confirmed');
  const summary = fullyConfirmed
    ? 'Confirmed seats are available for your full journey. Book now.'
    : 'Confirmed seats are available for part of your journey. Book the confirmed legs below.';

  return {
    status: 'success',
    vacantBerth: { vbd: [], error: null },
    summary,
    structuredSeats: seats,
    bookingPlan: plan,
    totalPrice: alt.totalFare ?? undefined,
    ...(resolvedSchedule ? { trainSchedule: resolvedSchedule } : {}),
    debugLog: alt.debugLog,
  };
}

/** Per-task outcome captured after a cron run, for CronRunLog output. */
export type RunDueTaskResult = {
  taskId: string;
  trainNumber: string;
  from: string;
  to: string;
  journeyDate: string | null;
  status: string;
  retryCount: number;
  lastError: string | null;
  emailStatus?: string | null;
  whatsappStatus?: string | null;
};

/** What one `runDueTasks()` invocation processed — the run's input + output. */
export type RunDueTasksResult = {
  istNow: string;
  claimedTaskIds: string[];
  tasksRun: number;
  results: RunDueTaskResult[];
};

@Injectable()
export class JourneyTaskService {
  private readonly logger = new Logger(JourneyTaskService.name);
  private activeChartWorkers = 0;

  constructor(
    private prisma: PrismaService,
    private chartTime: ChartTimeService,
    private irctc: IrctcService,
    private trainComposition: TrainCompositionService,
    private service2: Service2Service,
    private notificationService: NotificationService,
    private bookingV2Service: BookingV2Service,
    @Optional()
    private alternativeSearchTaskService?: AlternativeSearchTaskService,
    @Optional()
    private refundsService?: ChartAlertRefundsService,
  ) {}

  private chartTaskConcurrency(): number {
    return boundedEnvInt(
      'CHART_TASK_CONCURRENCY',
      DEFAULT_CHART_TASK_CONCURRENCY,
      1,
      10,
    );
  }

  private chartTaskDeadlineSeconds(): number {
    return boundedEnvInt(
      'CHART_TASK_DEADLINE_SECONDS',
      DEFAULT_CHART_TASK_DEADLINE_SECONDS,
      30,
      900,
    );
  }

  /**
   * Validates journey monitoring request (schedule, run day, route, optional station filter).
   * On success returns schedule + resolved route segment so callers avoid a second schedule fetch.
   */
  async validateJourneyForMonitoring(params: {
    trainNumber: string;
    fromStationCode: string;
    toStationCode: string;
    journeyDate: string;
    trainStartDate?: string;
    stationCodesToMonitor?: string[];
  }): Promise<JourneyValidationResult> {
    const jYmd = parseJourneyYmdForValidation(params.journeyDate);
    const startYmd = params.trainStartDate
      ? parseJourneyYmdForValidation(params.trainStartDate)
      : null;

    console.log('jYmd', jYmd, 'trainStartDate', startYmd);
    if (!jYmd) {
      return {
        valid: false,
        errors: [
          {
            code: 'INVALID_JOURNEY_DATE',
            message: 'Journey date must be a valid YYYY-MM-DD.',
          },
        ],
      };
    }

    const fromCode = params.fromStationCode.trim().toUpperCase();
    const toCode = params.toStationCode.trim().toUpperCase();
    const trainNumber = params.trainNumber.trim();

    const scheduleResult = await this.irctc.getTrainSchedule(trainNumber, {
      fillRunsOnFromComposition: {
        jDate: jYmd,
        boardingStation: fromCode,
      },
    });
    if (!scheduleResult.ok) {
      if (scheduleResult.reason === 'maintenance') {
        return {
          valid: false,
          errors: [
            {
              code: 'IRCTC_MAINTENANCE',
              message:
                'IRCTC is temporarily unavailable (maintenance or downtime). Please try again later.',
            },
          ],
        };
      }
      return {
        valid: false,
        errors: [
          {
            code: 'SCHEDULE_UNAVAILABLE',
            message:
              'Train schedule not found. Please try again after the route is loaded.',
          },
        ],
      };
    }

    const schedule = scheduleResult.schedule;
    if (!schedule.stationList?.length) {
      return {
        valid: false,
        errors: [
          {
            code: 'SCHEDULE_UNAVAILABLE',
            message:
              'Train schedule not found. Please try again after the route is loaded.',
          },
        ],
      };
    }

    const boardingStn = schedule.stationList.find(
      (s) => s.stationCode === fromCode,
    );
    const dayCount = stationDayCount(boardingStn);
    let resolvedTrainStartDate = startYmd;
    let resolvedBoardingDate = jYmd;

    if (resolvedTrainStartDate && dayCount > 1) {
      if (jYmd === resolvedTrainStartDate) {
        const computedBoardingDate = DateTime.fromISO(resolvedTrainStartDate)
          .plus({ days: dayCount - 1 })
          .toISODate();
        if (computedBoardingDate) {
          resolvedBoardingDate = computedBoardingDate;
        }
      }
    } else if (!resolvedTrainStartDate && jYmd) {
      if (dayCount > 1) {
        const boardDate = DateTime.fromISO(jYmd);
        resolvedTrainStartDate = boardDate
          .minus({ days: dayCount - 1 })
          .toISODate();
      } else {
        resolvedTrainStartDate = jYmd;
      }
    }

    const validationDate = resolvedTrainStartDate || resolvedBoardingDate;
    const runDayErr = getTrainDoesNotRunOnDateError(
      validationDate,
      schedule.trainRunsOn,
    );
    if (runDayErr) {
      // If we inferred or used a trainStartDate that is different from boarding date
      if (
        resolvedTrainStartDate &&
        resolvedTrainStartDate !== resolvedBoardingDate
      ) {
        runDayErr.message = `This train does not start its journey on ${resolvedTrainStartDate} (the date it would have to start to reach your boarding station ${fromCode} on ${resolvedBoardingDate}).`;
      }
      return { valid: false, errors: [runDayErr] };
    }

    const list = schedule.stationList as Array<{
      stationCode?: string;
      stationName?: string;
    }>;
    const codes = list
      .map((s) => String(s.stationCode ?? '').trim())
      .filter(Boolean);
    const fromIdx = codes.findIndex((c) => c === fromCode);
    const toIdx = codes.findIndex((c) => c === toCode);
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= toIdx) {
      return {
        valid: false,
        errors: [
          {
            code: 'ROUTE_INVALID',
            message:
              'From/to stations not found on this train route or invalid order.',
          },
        ],
      };
    }

    return {
      valid: true,
      context: {
        schedule,
        fromCode,
        toCode,
        trainNumber,
        stationsToProcess: [fromCode],
        jYmd: resolvedBoardingDate,
        trainStartDate: resolvedTrainStartDate || resolvedBoardingDate,
      },
    };
  }

  private throwIfInvalidJourney(v: JourneyValidationResult): asserts v is {
    valid: true;
    context: JourneyValidContext;
  } {
    if (v.valid) return;
    const e = v.errors[0];
    if (e.code === 'TRAIN_DOES_NOT_RUN_ON_DATE') {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: e.code,
        message: e.message,
        runningDayNames: e.runningDayNames ?? [],
        nextRunDate: e.nextRunDate ?? null,
        nextRunDayAndDate: e.nextRunDayAndDate ?? null,
        requestedJourneyDate: e.requestedJourneyDate,
      });
    }
    throw new Error(e.message);
  }

  /**
   * Create one task per chart event for the boarding station.
   * If chart time is already past, run the check immediately and mark task completed.
   * Returns journeyRequestId and list of tasks.
   */
  async createJourneyTasks(
    params: {
      trainNumber: string;
      trainName?: string;
      fromStationCode: string;
      toStationCode: string;
      journeyDate: string;
      classCode: string;
      stationCodesToMonitor?: string[];
      email?: string;
      mobile?: string;
      phoneCallConsent?: boolean;
    } & PinnedChartTime,
    /** When set (e.g. after POST journey/validate), skips a duplicate schedule fetch. */
    opts?: {
      validatedContext?: JourneyValidContext;
      journeyRequestId?: string;
    },
  ): Promise<{
    journeyRequestId: string;
    tasks: Array<{
      id: string;
      stationCode: string;
      chartAt: string;
      status: string;
    }>;
  }> {
    requirePinnedChartTime(params);
    const validation: JourneyValidationResult = opts?.validatedContext
      ? { valid: true, context: opts.validatedContext }
      : await this.validateJourneyForMonitoring(params);
    this.throwIfInvalidJourney(validation);
    const { schedule, fromCode, toCode, trainNumber } = validation.context;

    const journeyDate = new Date(validation.context.jYmd);
    const classCode = (params.classCode || '3A').trim().toUpperCase();
    const email = params.email?.trim().toLowerCase() || undefined;
    // Normalize to E.164 (add 91 prefix for 10-digit Indian numbers) so the
    // DB always stores a consistent format regardless of what the client sent.
    const rawMobile = params.mobile?.trim() || undefined;
    const mobile = rawMobile ? toE164(rawMobile) : undefined;
    const trainStartDate = new Date(validation.context.trainStartDate);

    const existingContact =
      email || mobile
        ? await this.prisma.monitoringContact.findFirst({
            where: {
              OR: [
                ...(email ? [{ email }] : []),
                ...(mobile ? [{ mobile }] : []),
              ].filter((o) => Object.keys(o).length > 0),
            },
          })
        : null;

    let monitoringContactId: string | undefined;
    if (existingContact) {
      monitoringContactId = existingContact.id;
      if (email && existingContact.email !== email) {
        try {
          await this.prisma.monitoringContact.update({
            where: { id: existingContact.id },
            data: { email },
          });
        } catch (err: unknown) {
          if (!isPrismaUniqueViolation(err)) throw err;
        }
      }
      if (mobile && existingContact.mobile !== mobile) {
        try {
          await this.prisma.monitoringContact.update({
            where: { id: existingContact.id },
            data: { mobile },
          });
        } catch (err: unknown) {
          if (!isPrismaUniqueViolation(err)) throw err;
        }
      }
    } else if (email || mobile) {
      try {
        const created = await this.prisma.monitoringContact.create({
          data: { email: email || null, mobile: mobile || null },
        });
        monitoringContactId = created.id;
      } catch (err: unknown) {
        if (!isPrismaUniqueViolation(err)) throw err;
        const conflict = await this.prisma.monitoringContact.findFirst({
          where: {
            OR: [
              ...(email ? [{ email }] : []),
              ...(mobile ? [{ mobile }] : []),
            ].filter((o) => Object.keys(o).length > 0),
          },
        });
        if (conflict) {
          monitoringContactId = conflict.id;
        }
      }
    }

    const trainName = params.trainName ?? schedule.trainName;
    const taskSpecs = buildChartTaskSchedule(trainStartDate, params);

    const jid = opts?.journeyRequestId || randomUUID();

    const createdTasks = taskSpecs.map((spec) => ({
      id: randomUUID(),
      journeyRequestId: jid,
      trainNumber,
      trainName,
      fromStationCode: fromCode,
      toStationCode: toCode,
      stationCode: fromCode,
      journeyDate,
      trainStartDate: new Date(validation.context.trainStartDate),
      chartAt: spec.chartAt,
      chartNumber: spec.chartNumber,
      status: 'pending',
      retryCount: 0,
      nextRunAt: null,
      lockedAt: null,
      lastError: null,
    }));

    await this.prisma.$transaction([
      this.prisma.journeyMonitoringRequest.create({
        data: {
          id: jid,
          monitoringContactId: monitoringContactId ?? null,
          trainNumber,
          fromStationCode: fromCode,
          toStationCode: toCode,
          journeyDate,
          classCode,
        },
      }),
      this.prisma.journeyMonitorContact.create({
        data: journeyMonitorContactData({
          journeyRequestId: jid,
          email,
          mobile,
          phoneCallConsent: params.phoneCallConsent,
        }),
      }),
      this.prisma.chartTimeAvailabilityTask.createMany({
        data: createdTasks,
      }),
    ]);

    const tasks = createdTasks.map((t) => ({
      id: t.id,
      stationCode: t.stationCode,
      chartAt: t.chartAt.toISOString(),
      status: t.status,
    }));

    return { journeyRequestId: jid, tasks };
  }

  /**
   * Check if an active/existing monitoring request already exists for the same user
   * (matching email or mobile), train number, origin station, destination station, and journey date.
   */
  async findDuplicateAlert(params: {
    trainNumber: string;
    fromStationCode: string;
    toStationCode: string;
    journeyDate: string | Date;
    email?: string;
    mobile?: string;
  }): Promise<{ id: string } | null> {
    const email = params.email?.trim().toLowerCase() || undefined;
    const rawMobile = params.mobile?.trim() || undefined;
    const mobile = rawMobile ? toE164(rawMobile) : undefined;

    if (!email && !mobile) return null;

    const trainNumber = params.trainNumber.trim();
    const fromCode = params.fromStationCode.trim().toUpperCase();
    const toCode = (params.toStationCode || '').trim().toUpperCase();
    const journeyDateStr =
      params.journeyDate instanceof Date
        ? params.journeyDate.toISOString().slice(0, 10)
        : String(params.journeyDate).trim().slice(0, 10);

    return this.prisma.journeyMonitoringRequest.findFirst({
      select: { id: true },
      where: {
        trainNumber,
        fromStationCode: fromCode,
        toStationCode: toCode,
        journeyDate: new Date(journeyDateStr),
        monitoringContact: {
          OR: [...(email ? [{ email }] : []), ...(mobile ? [{ mobile }] : [])],
        },
      },
    });
  }

  async hasDuplicateAlert(
    params: Parameters<JourneyTaskService['findDuplicateAlert']>[0],
  ): Promise<boolean> {
    return Boolean(await this.findDuplicateAlert(params));
  }

  /**
   * Best-effort lookup of the chart-alert payment backing a monitoring
   * request, so the admin "Monitoring requested" email can show payment
   * details for paid alerts. Never throws — email context is optional and
   * must not break queueing.
   */
  private async findAdminPaymentDetails(
    paymentRef?: string,
    journeyRequestId?: string,
  ): Promise<AdminMonitoringPaymentDetails | null> {
    const ref = paymentRef?.trim() || undefined;
    const jid = journeyRequestId?.trim() || undefined;
    if (!ref && !jid) return null;
    try {
      const row = await this.prisma.chartAlertPayment.findFirst({
        where: {
          OR: [
            ...(ref ? [{ id: ref }] : []),
            ...(jid ? [{ journeyRequestId: jid }] : []),
          ],
        },
        select: {
          id: true,
          status: true,
          amount: true,
          currency: true,
          razorpayPaymentId: true,
          razorpayOrderId: true,
          paidAt: true,
        },
      });
      if (!row) return null;
      return {
        ref: row.id,
        status: row.status,
        amount: row.amount,
        currency: row.currency,
        razorpayPaymentId: row.razorpayPaymentId,
        razorpayOrderId: row.razorpayOrderId,
        paidAt: row.paidAt?.toISOString?.() ?? null,
      };
    } catch (err) {
      this.logger.warn(
        `[journey/queue] admin payment lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  async queueJourneyMonitoring(
    params: {
      trainNumber: string;
      trainName?: string;
      fromStationCode: string;
      toStationCode: string;
      journeyDate: string;
      classCode: string;
      stationCodesToMonitor?: string[];
      email?: string;
      mobile?: string;
      phoneCallConsent?: boolean;
      trainStartDate?: string;
      /** Verified PAID chart_alert_payment ref (POST /journey paymentRef). */
      paymentRef?: string;
    } & PinnedChartTime,
    journeyRequestId?: string,
  ): Promise<boolean> {
    try {
      const validation = await this.validateJourneyForMonitoring(params);
      if (!validation.valid) {
        this.logger.warn(
          `[journey/queue] Validation failed for train=${params.trainNumber} from=${params.fromStationCode} to=${params.toStationCode} jid=${journeyRequestId}: ${JSON.stringify(validation.errors)}`,
        );
        return false;
      }

      const isDuplicate = await this.hasDuplicateAlert({
        trainNumber: params.trainNumber,
        fromStationCode: params.fromStationCode,
        toStationCode: params.toStationCode,
        journeyDate: params.journeyDate,
        email: params.email,
        mobile: params.mobile,
      });
      if (isDuplicate) {
        this.logger.log(
          `[journey/queue] Duplicate alert request detected for train=${params.trainNumber} from=${params.fromStationCode} to=${params.toStationCode} date=${params.journeyDate}; skipping creation`,
        );
        // Duplicate means the alert already exists — treat as fulfilled so
        // paid flows don't report failure for an already-monitored journey.
        return true;
      }

      const result = await this.createJourneyTasks(params, {
        validatedContext: validation.context,
        journeyRequestId,
      });

      // PAUSED: admin "Monitoring requested" email disabled for now.
      // Re-enable by uncommenting (findAdminPaymentDetails feeds only this email).
      // const payment = await this.findAdminPaymentDetails(
      //   params.paymentRef,
      //   result.journeyRequestId,
      // );
      //
      // void this.notificationService
      //   .sendAdminMonitoringRequestEmail({
      //     journeyRequestId: result.journeyRequestId,
      //     taskCount: result.tasks.length,
      //     trainNumber: params.trainNumber,
      //     trainName: params.trainName,
      //     fromStationCode: params.fromStationCode,
      //     toStationCode: params.toStationCode,
      //     journeyDate: params.journeyDate,
      //     classCode: params.classCode,
      //     stationCodesToMonitor: [validation.context.fromCode],
      //     userEmail: params.email,
      //     userMobile: params.mobile,
      //     payment,
      //   })
      //   .catch((err) =>
      //     this.logger.error(
      //       'Admin monitoring request notification failed',
      //       err instanceof Error ? err.stack || err.message : String(err),
      //     ),
      //   );
      return true;
    } catch (err) {
      this.logger.error(
        `[journey/queue] Failed to process background journey monitoring for train=${params.trainNumber} jid=${journeyRequestId}: ${err instanceof Error ? err.stack || err.message : String(err)}`,
      );
      return false;
    }
  }

  /**
   * Queue a "chart prepared — no specific destination" alert task. Skips the
   * route/IRCTC validation (we only need the boarding station's chart time)
   * and writes the row with `toStationCode = ''` plus a `resultPayload` flag
   * so `runTask` knows to route to `notificationService.notifyChartPrepared`
   * instead of running the full availability check.
   */
  async queueChartPreparedMonitoring(
    params: {
      trainNumber: string;
      trainName?: string;
      fromStationCode: string;
      toStationCode: string; // expected to be '' (the no-destination sentinel)
      journeyDate: string;
      classCode: string;
      stationCodesToMonitor?: string[];
      email?: string;
      mobile?: string;
      phoneCallConsent?: boolean;
      trainStartDate?: string;
      /** Verified PAID chart_alert_payment ref (POST /journey paymentRef). */
      paymentRef?: string;
    } & PinnedChartTime,
    journeyRequestId?: string,
  ): Promise<boolean> {
    requirePinnedChartTime(params);
    if (params.toStationCode) {
      this.logger.warn(
        `[journey/queue-chart-prepared] called with non-empty toStationCode=${params.toStationCode}; falling through to queueJourneyMonitoring`,
      );
      return this.queueJourneyMonitoring(params, journeyRequestId);
    }

    const fromCode = params.fromStationCode.trim().toUpperCase();
    const trainNumber = params.trainNumber.trim();
    const jYmd = parseJourneyYmdForValidation(params.journeyDate);
    if (!jYmd) {
      this.logger.warn(
        `[journey/queue-chart-prepared] invalid journeyDate=${params.journeyDate}; skipping`,
      );
      return false;
    }

    const isDuplicate = await this.hasDuplicateAlert({
      trainNumber,
      fromStationCode: fromCode,
      toStationCode: '',
      journeyDate: jYmd,
      email: params.email,
      mobile: params.mobile,
    });
    if (isDuplicate) {
      this.logger.log(
        `[journey/queue-chart-prepared] Duplicate alert request detected for train=${trainNumber} from=${fromCode} date=${jYmd}; skipping creation`,
      );
      return true;
    }

    // Resolve just the schedule + boarding-station chart time. We bypass
    // validateJourneyForMonitoring because that requires a destination on
    // the route; here the destination is empty by design.
    const scheduleResult = await this.irctc.getTrainSchedule(trainNumber, {
      fillRunsOnFromComposition: {
        jDate: jYmd,
        boardingStation: fromCode,
      },
    });
    if (!scheduleResult.ok || !scheduleResult.schedule.stationList?.length) {
      this.logger.warn(
        `[journey/queue-chart-prepared] schedule unavailable for train=${trainNumber} station=${fromCode}: ${scheduleResult.ok ? 'empty stationList' : scheduleResult.reason}`,
      );
      return false;
    }
    const schedule = scheduleResult.schedule;
    const boardingStn = schedule.stationList.find(
      (s) =>
        String(s.stationCode ?? '')
          .trim()
          .toUpperCase() === fromCode,
    );
    if (!boardingStn) {
      this.logger.warn(
        `[journey/queue-chart-prepared] boarding station ${fromCode} not found on train=${trainNumber} route`,
      );
      return false;
    }
    const dayCount = stationDayCount(boardingStn);
    const startYmd = params.trainStartDate
      ? parseJourneyYmdForValidation(params.trainStartDate)
      : null;
    let resolvedTrainStartDate = startYmd;
    let resolvedBoardingDate = jYmd;
    if (resolvedTrainStartDate && dayCount > 1) {
      if (jYmd === resolvedTrainStartDate) {
        const computedBoardingDate = DateTime.fromISO(resolvedTrainStartDate)
          .plus({ days: dayCount - 1 })
          .toISODate();
        if (computedBoardingDate) resolvedBoardingDate = computedBoardingDate;
      }
    } else if (!resolvedTrainStartDate) {
      resolvedTrainStartDate =
        dayCount > 1
          ? (DateTime.fromISO(jYmd)
              .minus({ days: dayCount - 1 })
              .toISODate() ?? jYmd)
          : jYmd;
    }

    const trainStartDateObj = new Date(resolvedTrainStartDate);
    const email = params.email?.trim().toLowerCase() || undefined;
    const rawMobile = params.mobile?.trim() || undefined;
    const mobile = rawMobile ? toE164(rawMobile) : undefined;
    const classCode = (params.classCode || '3A').trim().toUpperCase();

    // Lookup / create contact.
    let monitoringContactId: string | undefined;
    const existingContact =
      email || mobile
        ? await this.prisma.monitoringContact.findFirst({
            where: {
              OR: [
                ...(email ? [{ email }] : []),
                ...(mobile ? [{ mobile }] : []),
              ].filter((o) => Object.keys(o).length > 0),
            },
          })
        : null;
    if (existingContact) {
      monitoringContactId = existingContact.id;
    } else if (email || mobile) {
      try {
        const created = await this.prisma.monitoringContact.create({
          data: { email: email || null, mobile: mobile || null },
        });
        monitoringContactId = created.id;
      } catch (err: unknown) {
        if (!isPrismaUniqueViolation(err)) throw err;
        const conflict = await this.prisma.monitoringContact.findFirst({
          where: {
            OR: [
              ...(email ? [{ email }] : []),
              ...(mobile ? [{ mobile }] : []),
            ].filter((o) => Object.keys(o).length > 0),
          },
        });
        if (conflict) monitoringContactId = conflict.id;
      }
    }

    const taskSpecs = buildChartTaskSchedule(trainStartDateObj, params);

    const jid = journeyRequestId || randomUUID();
    const trainName = params.trainName ?? schedule.trainName;
    const journeyDateObj = new Date(resolvedBoardingDate);
    const resultPayload = {
      mode: 'chart_prepared_only',
    } as const;

    const createdTasks = taskSpecs.map((spec) => ({
      id: randomUUID(),
      journeyRequestId: jid,
      trainNumber,
      trainName,
      fromStationCode: fromCode,
      toStationCode: '', // sentinel for the no-destination flow
      stationCode: fromCode,
      journeyDate: journeyDateObj,
      trainStartDate: trainStartDateObj,
      chartAt: spec.chartAt,
      chartNumber: spec.chartNumber,
      status: 'pending',
      retryCount: 0,
      nextRunAt: null,
      lockedAt: null,
      lastError: null,
      resultPayload: { ...resultPayload },
    }));

    await this.prisma.$transaction([
      this.prisma.journeyMonitoringRequest.create({
        data: {
          id: jid,
          monitoringContactId: monitoringContactId ?? null,
          trainNumber,
          fromStationCode: fromCode,
          toStationCode: '',
          journeyDate: journeyDateObj,
          classCode,
        },
      }),
      this.prisma.journeyMonitorContact.create({
        data: journeyMonitorContactData({
          journeyRequestId: jid,
          email,
          mobile,
          phoneCallConsent: params.phoneCallConsent,
        }),
      }),
      this.prisma.chartTimeAvailabilityTask.createMany({
        data: createdTasks,
      }),
    ]);

    // PAUSED: admin "Monitoring requested" email disabled for now.
    // void this.notificationService
    //   .sendAdminMonitoringRequestEmail({
    //     journeyRequestId: jid,
    //     taskCount: createdTasks.length,
    //     trainNumber,
    //     trainName,
    //     fromStationCode: fromCode,
    //     toStationCode: '',
    //     journeyDate: resolvedBoardingDate,
    //     classCode,
    //     stationCodesToMonitor: [fromCode],
    //     userEmail: email,
    //     userMobile: mobile,
    //     payment: await this.findAdminPaymentDetails(params.paymentRef, jid),
    //   })
    //   .catch((err) =>
    //     this.logger.error(
    //       'Admin chart-prepared monitoring request notification failed',
    //       err instanceof Error ? err.stack || err.message : String(err),
    //     ),
    //   );
    return true;
  }

  /**
   * Run a single ChartTimeAvailabilityTask by calling the Service2 check API
   * internally to find available seats at chart time.
   */
  private async updateTaskForAttempt(
    taskId: string,
    leaseVersion: number | undefined,
    data: Prisma.ChartTimeAvailabilityTaskUpdateManyMutationInput,
  ): Promise<boolean> {
    if (leaseVersion == null) {
      await this.prisma.chartTimeAvailabilityTask.update({
        where: { id: taskId },
        data,
      });
      return true;
    }

    const updated = await this.prisma.chartTimeAvailabilityTask.updateMany({
      where: { id: taskId, leaseVersion },
      data,
    });
    return updated.count === 1;
  }

  private async expireTaskAttempt(
    claim: ChartTaskClaim,
    reason: string,
  ): Promise<boolean> {
    const shouldRetry = claim.retry_count < MAX_CHART_TASK_ATTEMPTS;
    const nextRunAt = shouldRetry
      ? new Date(Date.now() + retryDelayMsForAttempt(claim.retry_count))
      : null;
    const updated = await this.prisma.chartTimeAvailabilityTask.updateMany({
      where: {
        id: claim.id,
        leaseVersion: claim.lease_version,
        status: 'running',
      },
      data: {
        status: shouldRetry ? 'pending' : 'failed',
        nextRunAt,
        lockedAt: null,
        completedAt: shouldRetry ? null : new Date(),
        lastError: reason.slice(0, 1000),
        leaseVersion: { increment: 1 },
      },
    });
    if (updated.count > 0) {
      this.logger.warn(
        `[journey] ${reason}; task=${claim.id} attempt=${claim.retry_count}${nextRunAt ? ` retryAt=${nextRunAt.toISOString()}` : ''}`,
      );
    }
    return updated.count > 0;
  }

  private async runClaimedTask(claim: ChartTaskClaim): Promise<void> {
    const deadlineSeconds = this.chartTaskDeadlineSeconds();
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const work = this.runTask(
      claim.id,
      true,
      claim.lease_version,
      controller.signal,
    ).catch(async (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await this.expireTaskAttempt(
          claim,
          `Chart task worker failed: ${message}`,
        );
      } catch (expiryError) {
        this.logger.error(
          `Failed to release chart task ${claim.id} after worker error`,
          expiryError,
        );
      }
    });
    if (claim.to_station_code === '') {
      await work;
      return;
    }

    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        void (async () => {
          try {
            const expired = await this.expireTaskAttempt(
              claim,
              `Chart task attempt timed out after ${deadlineSeconds} seconds`,
            );
            controller.abort(new Error('Chart task deadline exceeded'));
            if (!expired) await work;
          } catch (expiryError) {
            controller.abort(new Error('Chart task deadline exceeded'));
            this.logger.error(
              `Failed to expire timed-out chart task ${claim.id}`,
              expiryError,
            );
            await work;
          } finally {
            resolve();
          }
        })();
      }, deadlineSeconds * 1000);
      timer.unref?.();
    });

    try {
      await Promise.race([work, timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * No-destination variant of `runTask`. Skips the IRCTC availability check
   * and just dispatches a `chart_prepared_only` notification with a
   * short-link to the search page. Used when the user set up an alert
   * without picking a destination station.
   */
  private async runChartPreparedTask(
    taskId: string,
    force: boolean,
    task: ChartTimeAvailabilityTask,
    leaseVersion?: number,
  ): Promise<void> {
    const now = new Date();
    const firstRunAt = task.firstRunAt ?? now;
    const claimed = await this.updateTaskForAttempt(taskId, leaseVersion, {
      status: 'running',
      retryCount: { increment: task.status === 'pending' ? 1 : 0 },
      lockedAt: now,
      completedAt: null,
      lastError: null,
      firstRunAt,
    });
    if (!claimed) return;

    try {
      const contact = await this.prisma.journeyMonitorContact.findUnique({
        where: { journeyRequestId: task.journeyRequestId },
      });
      if (!contact || (!contact.email && !contact.mobile)) {
        await this.updateTaskForAttempt(taskId, leaseVersion, {
          status: 'completed',
          completedAt: new Date(),
          lockedAt: null,
          nextRunAt: null,
          lastError: 'no contact for chart_prepared task',
        });
        return;
      }

      const status = await this.dispatchTaskNotification(
        { ...task, status: 'running' },
        contact,
      );
      await this.updateTaskForAttempt(taskId, leaseVersion, {
        status: 'completed',
        completedAt: new Date(),
        lockedAt: null,
        nextRunAt: null,
        lastError: null,
        firstRunAt,
        ...(await this.notificationStateUpdate(task, contact, status)),
      });
    } catch (e) {
      this.logger.error(
        `runChartPreparedTask failed for task=${taskId}`,
        e instanceof Error ? e.stack || e.message : String(e),
      );
      await this.updateTaskForAttempt(taskId, leaseVersion, {
        status: 'failed',
        lastError: (e instanceof Error ? e.message : String(e)).slice(0, 1000),
        completedAt: new Date(),
        lockedAt: null,
        nextRunAt: null,
      });
    }
    void force; // signature parity with runTask
  }

  async runTask(
    taskId: string,
    force = false,
    leaseVersion?: number,
    signal?: AbortSignal,
  ): Promise<void> {
    const task = await this.prisma.chartTimeAvailabilityTask.findUnique({
      where: { id: taskId },
    });
    if (
      !task ||
      (!force && task.status !== 'pending') ||
      (leaseVersion != null &&
        (task.status !== 'running' || task.leaseVersion !== leaseVersion))
    ) {
      return;
    }

    // No-destination flow: skip the IRCTC availability check entirely and
    // just send a "chart prepared — check tickets on our platform" notification.
    if (task.toStationCode === '') {
      await this.runChartPreparedTask(taskId, force, task, leaseVersion);
      return;
    }

    const attemptNumber =
      (task.retryCount ?? 0) + (task.status === 'pending' ? 1 : 0);

    let firstRunAt = task.firstRunAt;

    if (task.status === 'pending') {
      const now = new Date();
      if (!firstRunAt) {
        firstRunAt = now;
      }
      const claimed = await this.updateTaskForAttempt(taskId, leaseVersion, {
        status: 'running',
        retryCount: { increment: 1 },
        lockedAt: now,
        completedAt: null,
        lastError: null,
        firstRunAt,
      });
      if (!claimed) return;
    } else if (!firstRunAt) {
      firstRunAt = new Date();
    }

    const journeyDateStr = task.journeyDate.toISOString().slice(0, 10);
    const trainStartDateStr = task.trainStartDate
      ? task.trainStartDate.toISOString().slice(0, 10)
      : journeyDateStr;

    try {
      console.log('running task', task.id);
      console.log('task', {
        trainNumber: task.trainNumber,
        stationCode: task.stationCode,
        journeyDate: journeyDateStr,
        trainStartDate: trainStartDateStr,
        destinationStation: task.toStationCode,
      });
      // Resolve the class the user subscribed for so we probe the same class
      // they entered in the alert (the rest of the OD comes from the task).
      const monitorRequest =
        await this.prisma.journeyMonitoringRequest.findUnique({
          where: { id: task.journeyRequestId },
        });
      const subscribedClass = monitorRequest?.classCode?.trim().toUpperCase();

      // Check for vacant berths with the same engine the Search Route uses
      // (alternate paths over ConfirmTkt availability + IRCTC schedule). It
      // already retries across ±station offsets internally, so there's no
      // manual offset loop here. If the user selected 'ANY',
      // passing undefined avlClasses triggers the multi-class best seats algorithm.
      const alt = await this.bookingV2Service.findAlternatePaths({
        trainNumber: task.trainNumber,
        from: task.fromStationCode || task.stationCode,
        to: task.toStationCode,
        date: journeyDateStr,
        avlClasses:
          subscribedClass && subscribedClass !== 'ANY'
            ? [subscribedClass]
            : undefined,
        quota: 'GN',
        signal,
      });
      signal?.throwIfAborted();
      const scheduleRes = await Promise.resolve(
        this.irctc?.getTrainSchedule?.(task.trainNumber),
      ).catch(() => undefined);
      const isChartTimePassed = isTaskChartTimePassed(task);
      const result = alternatePathsToCheckResult(alt, {
        isChartTimePassed,
        trainSchedule: scheduleRes?.ok ? scheduleRes.schedule : undefined,
        trainName: task.trainName,
      });

      console.log('result', result);

      const status = result.status === 'success' ? 'completed' : 'failed';

      const isNotPrepared =
        status === 'failed' &&
        (result as any).chartStatus?.kind === 'not_prepared_yet';

      if (isNotPrepared) {
        const delayMs = 30 * 60_000; // 30 minutes
        const nextRunAt = new Date(Date.now() + delayMs);
        const updated = await this.updateTaskForAttempt(taskId, leaseVersion, {
          status: 'pending',
          resultPayload: result as object,
          nextRunAt,
          lockedAt: null,
          completedAt: null,
          retryCount: Math.max(0, attemptNumber - 1),
          lastError: chartTaskFailureText(result).slice(0, 1000),
          firstRunAt: firstRunAt || new Date(),
        });
        if (!updated) return;
        console.log(
          'scheduled chart task retry for chart not prepared',
          taskId,
          'nextRunAt',
          nextRunAt.toISOString(),
        );
        return;
      }

      if (status === 'failed' && attemptNumber < MAX_CHART_TASK_ATTEMPTS) {
        await this.scheduleTaskRetry(
          taskId,
          result,
          attemptNumber,
          firstRunAt || new Date(),
          leaseVersion,
        );
        return;
      }

      if (result.status === 'success' && result.structuredSeats) {
        // Find it from the origin and remove the fare option temporarily per requirements
        result.structuredSeats = result.structuredSeats.map((seat) => {
          const copy = { ...seat } as Record<string, unknown>;
          delete copy.fare;
          return copy as StructuredSeat;
        });
      }

      const resultPersisted = await this.updateTaskForAttempt(
        taskId,
        leaseVersion,
        {
          status: status === 'completed' ? 'running' : status,
          resultPayload: result as object,
          completedAt: status === 'completed' ? null : new Date(),
          lockedAt: status === 'completed' ? task.lockedAt : null,
          nextRunAt: null,
          lastError:
            status === 'failed'
              ? chartTaskFailureText(result).slice(0, 1000)
              : null,
          firstRunAt: firstRunAt || new Date(),
        },
      );
      if (!resultPersisted) return;

      if (status === 'completed') {
        const contact = await this.prisma.journeyMonitorContact.findUnique({
          where: { journeyRequestId: task.journeyRequestId },
        });
        console.log('contact', contact);
        if (contact && (contact.email || contact.mobile)) {
          if (process.env.ENABLE_AUTO_SUBSCRIBE_MISSING_LEGS === 'true') {
            try {
              await this.autoSubscribeForMissingLegs({
                journeyRequestId: task.journeyRequestId,
                task,
                result,
                contact,
              });
            } catch (autoSubErr) {
              console.error(
                'Failed to auto-subscribe for missing legs',
                autoSubErr,
              );
            }
          }

          const hasTickets = hasBookablePlanForNotification(result);
          const monitoredClassCode = subscribedClass || '3A';

          try {
            const plan = (result.bookingPlan ?? []).filter(isFilledPlanItem);
            const isEndToEnd = isEndToEndJourneyConfirmed({
              fromStationCode: task.fromStationCode || task.stationCode,
              toStationCode: task.toStationCode,
              plan,
              stationScheduleList: result.trainSchedule?.stationList,
            });
            let refundInfo: RefundInfo | null = null;
            // No-destination chart-prepare alerts carry no end-to-end
            // availability promise, so they are never auto-refunded
            // (the refunds service enforces the same rule for all callers).
            if (
              !isEndToEnd &&
              Boolean(task.toStationCode?.trim()) &&
              this.refundsService
            ) {
              try {
                refundInfo = await this.refundsService.initiateRefundForJourney(
                  task.journeyRequestId,
                  `chart_no_full_journey_${task.trainNumber}_${journeyDateStr}`,
                );
              } catch (refundErr) {
                this.logger.warn(
                  `[journey] Refund attempt failed for task=${taskId}: ${refundErr instanceof Error ? refundErr.message : String(refundErr)}`,
                );
                refundInfo = { attempted: true, outcome: 'failed' };
              }
            }
            signal?.throwIfAborted();
            const status = await this.notificationService.notifyUser({
              email: contact.email,
              mobile: contact.mobile,
              task: {
                id: task.id,
                journeyRequestId: task.journeyRequestId,
                trainNumber: task.trainNumber,
                trainName: task.trainName,
                fromStationCode: task.fromStationCode || task.stationCode,
                stationCode: task.stationCode,
                toStationCode: task.toStationCode,
                journeyDate: task.journeyDate,
                chartAt: task.chartAt,
                chartNumber: task.chartNumber,
                trainStartDate: task.trainStartDate,
                classCode: subscribedClass,
              },
              result,
              refundInfo,
            });
            await this.updateTaskForAttempt(
              taskId,
              leaseVersion,
              await this.notificationStateUpdate(task, contact, status),
            );
          } catch (e) {
            if (signal?.aborted) return;
            console.error('Notification failed', e);
            const errLogs =
              e instanceof Error ? e.stack || e.message : String(e);
            void this.notificationService.sendAlertFailureReport({
              alertType: 'Journey Task Notification Rejection',
              recipientMobile: contact.mobile,
              recipientEmail: contact.email,
              trainNumber: task.trainNumber,
              trainName: task.trainName,
              fromStationCode: task.fromStationCode,
              toStationCode: task.toStationCode,
              journeyDate: task.journeyDate,
              failureReason:
                'Unhandled rejection during journey task notification',
              logs: errLogs,
              payload: { taskId, journeyRequestId: task.journeyRequestId },
            });
          }

          if (!hasTickets && this.alternativeSearchTaskService) {
            try {
              await this.alternativeSearchTaskService.enqueueTask({
                journeyTaskId: task.id,
                trainNumber: task.trainNumber,
                trainName: task.trainName || undefined,
                fromStationCode: task.fromStationCode,
                toStationCode: task.toStationCode,
                journeyDate: task.journeyDate,
                classCode:
                  monitoredClassCode === 'ANY' ? '3A' : monitoredClassCode,
                monitoringContactId: contact.id,
                email: contact.email || undefined,
                mobile: contact.mobile || undefined,
              });
              this.logger.log(
                `[journey] Enqueued alternate train search for task=${taskId}`,
              );
            } catch (err) {
              this.logger.warn(
                `[journey] Failed to enqueue alternate train search for task=${taskId}: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        }
        signal?.throwIfAborted();
        await this.updateTaskForAttempt(taskId, leaseVersion, {
          status: 'completed',
          completedAt: new Date(),
          lockedAt: null,
        });
      }
    } catch (err) {
      if (signal?.aborted) return;
      const message = err instanceof Error ? err.message : String(err);

      if (attemptNumber < MAX_CHART_TASK_ATTEMPTS) {
        await this.scheduleTaskRetry(
          taskId,
          { error: message },
          attemptNumber,
          firstRunAt || new Date(),
          leaseVersion,
        );
        return;
      }

      await this.updateTaskForAttempt(taskId, leaseVersion, {
        status: 'failed',
        resultPayload: { error: message } as object,
        completedAt: new Date(),
        lockedAt: null,
        nextRunAt: null,
        lastError: message.slice(0, 1000),
        firstRunAt: firstRunAt || new Date(),
      });
    }
  }

  private async scheduleTaskRetry(
    taskId: string,
    resultPayload: object,
    attemptNumber: number,
    firstRunAt?: Date,
    leaseVersion?: number,
  ): Promise<void> {
    const delayMs = retryDelayMsForAttempt(attemptNumber);
    const nextRunAt = new Date(Date.now() + delayMs);
    await this.updateTaskForAttempt(taskId, leaseVersion, {
      status: 'pending',
      resultPayload,
      nextRunAt,
      lockedAt: null,
      completedAt: null,
      lastError: chartTaskFailureText(resultPayload).slice(0, 1000),
      ...(firstRunAt ? { firstRunAt } : {}),
    });
    console.log(
      'scheduled chart task retry',
      taskId,
      'attempt',
      attemptNumber,
      'nextRunAt',
      nextRunAt.toISOString(),
    );
  }

  /**
   * Find pending tasks whose chart time has arrived (chartAt <= now) and run each
   * by calling the Service2 check API internally to find available seats.
   * Called by cron every minute.
   */
  /** Recent cron run/tick logs for the admin viewer. */
  async getRecentCronRuns(opts?: {
    limit?: number;
    cronName?: string;
    status?: string;
  }) {
    const limit = Math.min(Math.max(opts?.limit ?? 120, 1), 500);
    return this.prisma.cronRunLog.findMany({
      where: {
        ...(opts?.cronName ? { cronName: opts.cronName } : {}),
        ...(opts?.status ? { status: opts.status } : {}),
      },
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
  }

  /** Persist one cron run/tick (best-effort — never throws into the cron). */
  async logCronRun(entry: {
    cronName: string;
    startedAt: Date;
    status: string;
    isLeader?: boolean;
    tasksClaimed?: number;
    tasksRun?: number;
    completedCount?: number;
    failedCount?: number;
    input?: unknown;
    output?: unknown;
    error?: string | null;
  }): Promise<void> {
    try {
      const finishedAt = new Date();
      await this.prisma.cronRunLog.create({
        data: {
          cronName: entry.cronName,
          startedAt: entry.startedAt,
          finishedAt,
          durationMs: finishedAt.getTime() - entry.startedAt.getTime(),
          status: entry.status,
          isLeader: entry.isLeader ?? false,
          tasksClaimed: entry.tasksClaimed ?? 0,
          tasksRun: entry.tasksRun ?? 0,
          completedCount: entry.completedCount ?? 0,
          failedCount: entry.failedCount ?? 0,
          input: (entry.input ?? undefined) as
            Prisma.InputJsonValue | undefined,
          output: (entry.output ?? undefined) as
            Prisma.InputJsonValue | undefined,
          error: entry.error ?? null,
        },
      });
    } catch (e) {
      console.warn(
        'logCronRun failed:',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async runDueTasks(): Promise<RunDueTasksResult> {
    const istNow = DateTime.now().setZone('Asia/Kolkata');
    console.log(
      'running due tasks',
      istNow.toFormat('yyyy-MM-dd HH:mm:ss'),
      'IST',
    );

    const empty: RunDueTasksResult = {
      istNow: istNow.toFormat('yyyy-MM-dd HH:mm:ss'),
      claimedTaskIds: [],
      tasksRun: 0,
      results: [],
    };

    const availableWorkers = Math.max(
      0,
      this.chartTaskConcurrency() - this.activeChartWorkers,
    );
    if (availableWorkers === 0) {
      return empty;
    }

    // Reserve slots before the query awaits so overlapping cron ticks cannot
    // exceed this process's worker limit.
    this.activeChartWorkers += availableWorkers;
    let reservedWorkers = availableWorkers;

    let due: ChartTaskClaim[] = [];
    let attempt = 0;
    try {
      while (attempt < 2) {
        try {
          const deadlineSeconds = this.chartTaskDeadlineSeconds();
          due = await this.prisma.$queryRaw<ChartTaskClaim[]>`
            WITH exhausted AS (
              UPDATE "ChartTimeAvailabilityTask" t
              SET status = 'failed',
                  completed_at = (NOW() AT TIME ZONE 'utc'),
                  locked_at = NULL,
                  next_run_at = NULL,
                  last_error = COALESCE(
                    t.last_error,
                    'Chart task retry limit exhausted after an expired lease'
                  ),
                  lease_version = t.lease_version + 1
              WHERE t.completed_at IS NULL
                AND t.retry_count >= ${MAX_CHART_TASK_ATTEMPTS}
                AND t.status = 'running'
                AND (
                  t.locked_at IS NULL
                  OR t.locked_at <= (NOW() AT TIME ZONE 'utc') - (${deadlineSeconds} * INTERVAL '1 second')
                )
              RETURNING t.id
            ),
            candidates AS (
              SELECT t.id
              FROM "ChartTimeAvailabilityTask" t
              WHERE t.completed_at IS NULL
                AND t.retry_count < ${MAX_CHART_TASK_ATTEMPTS}
                AND (
                  (
                    t.status = 'pending'
                    AND t.chart_at <= (NOW() AT TIME ZONE 'utc')
                    AND (t.next_run_at IS NULL OR t.next_run_at <= (NOW() AT TIME ZONE 'utc'))
                  )
                  OR (
                    t.status = 'running'
                    AND (
                      t.locked_at IS NULL
                      OR t.locked_at <= (NOW() AT TIME ZONE 'utc') - (${deadlineSeconds} * INTERVAL '1 second')
                    )
                  )
                )
                AND NOT EXISTS (
                  SELECT 1 FROM "notification_unsubscribe" nu
                  JOIN "JourneyMonitorContact" jmc
                    ON jmc.journey_request_id = t.journey_request_id
                  WHERE nu.recipient = LOWER(TRIM(COALESCE(jmc.email, '')))
                     OR nu.recipient = TRIM(COALESCE(jmc.mobile, ''))
                )
              ORDER BY COALESCE(t.next_run_at, t.chart_at) ASC
              LIMIT ${availableWorkers}
              FOR UPDATE SKIP LOCKED
            )
            UPDATE "ChartTimeAvailabilityTask" t
            SET status = 'running',
                locked_at = (NOW() AT TIME ZONE 'utc'),
                retry_count = t.retry_count + 1,
                lease_version = t.lease_version + 1,
                first_run_at = COALESCE(t.first_run_at, (NOW() AT TIME ZONE 'utc')),
                completed_at = NULL,
                last_error = NULL
            FROM candidates
            WHERE t.id = candidates.id
            RETURNING t.id, t.retry_count, t.lease_version, t.to_station_code`;
          break;
        } catch (error) {
          attempt++;
          const msg = error instanceof Error ? error.message : String(error);
          console.warn(`runDueTasks query failed (attempt ${attempt}):`, msg);
          if (attempt >= 2) throw error;
          await new Promise((res) => setTimeout(res, 1000));
        }
      }
      this.activeChartWorkers -= availableWorkers - due.length;
      reservedWorkers = due.length;
      console.log('marked as running', due);
      const claimedTaskIds = due.map((t) => t.id);
      reservedWorkers = 0;
      await Promise.allSettled(
        due.map(async (task) => {
          try {
            await this.runClaimedTask(task);
          } finally {
            this.activeChartWorkers = Math.max(0, this.activeChartWorkers - 1);
          }
        }),
      );

      let results: RunDueTaskResult[] = [];
      if (claimedTaskIds.length > 0) {
        try {
          const rows = await this.prisma.chartTimeAvailabilityTask.findMany({
            where: { id: { in: claimedTaskIds } },
            select: {
              id: true,
              trainNumber: true,
              fromStationCode: true,
              toStationCode: true,
              journeyDate: true,
              status: true,
              retryCount: true,
              lastError: true,
              emailStatus: true,
              whatsappStatus: true,
            },
          });
          results = (rows ?? []).map((r) => ({
            taskId: r.id,
            trainNumber: r.trainNumber,
            from: r.fromStationCode,
            to: r.toStationCode,
            journeyDate: r.journeyDate?.toISOString().slice(0, 10) ?? null,
            status: r.status,
            retryCount: r.retryCount ?? 0,
            lastError: r.lastError ?? null,
            emailStatus: r.emailStatus,
            whatsappStatus: r.whatsappStatus,
          }));
        } catch (e) {
          console.warn(
            'runDueTasks: failed to summarize task outcomes:',
            e instanceof Error ? e.message : String(e),
          );
        }
      }

      return {
        istNow: istNow.toFormat('yyyy-MM-dd HH:mm:ss'),
        claimedTaskIds,
        tasksRun: due.length,
        results,
      };
    } finally {
      this.activeChartWorkers = Math.max(
        0,
        this.activeChartWorkers - reservedWorkers,
      );
    }
  }

  async getTasksByJourneyRequestId(journeyRequestId: string) {
    return this.prisma.chartTimeAvailabilityTask.findMany({
      where: { journeyRequestId },
      orderBy: { chartAt: 'asc' },
    });
  }

  getAllAlerts() {
    return this.prisma.chartTimeAvailabilityTask.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        contact: true,
      },
      take: 200, // Limit to recent 200 for now
    });
  }

  async getNotificationsAnalytics(
    groupBy: 'day' | 'week' | 'month' = 'day',
    startDate?: string,
    endDate?: string,
  ) {
    const start = startDate
      ? DateTime.fromISO(startDate, { zone: 'Asia/Kolkata' })
          .startOf('day')
          .toJSDate()
      : null;
    const end = endDate
      ? DateTime.fromISO(endDate, { zone: 'Asia/Kolkata' })
          .startOf('day')
          .plus({ days: 1 })
          .toJSDate()
      : null;

    // Payments are separate events so multiple chart tasks cannot multiply revenue.
    // Prisma timestamps store UTC; group both event streams into IST periods.
    const rawRows = await this.prisma.$queryRaw<
      Array<{
        date: string;
        total_notifications_created: number;
        total_delivered: number;
        whatsapp_delivered: number;
        email_delivered: number;
        unique_users: number;
        unique_trains_monitored: number;
        chart_subscription_amount_collected: bigint;
      }>
    >`
      WITH activity AS (
        SELECT id AS request_id, created_at AS occurred_at,
          monitoring_contact_id, train_number, 0 AS collected_amount
        FROM "JourneyMonitoringRequest"
        UNION ALL
        SELECT NULL, paid_at, NULL, NULL, amount
        FROM chart_alert_payment
        WHERE status = 'PAID' AND currency = 'INR' AND paid_at IS NOT NULL
      )
      SELECT
        DATE_TRUNC(${groupBy}, a.occurred_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date::text AS date,
        COUNT(DISTINCT a.request_id)::int AS total_notifications_created,
        COUNT(DISTINCT CASE WHEN ctat.email_notified_at IS NOT NULL OR ctat.whatsapp_notified_at IS NOT NULL THEN a.request_id END)::int AS total_delivered,
        COUNT(DISTINCT CASE WHEN ctat.whatsapp_notified_at IS NOT NULL THEN a.request_id END)::int AS whatsapp_delivered,
        COUNT(DISTINCT CASE WHEN ctat.email_notified_at IS NOT NULL THEN a.request_id END)::int AS email_delivered,
        COUNT(DISTINCT a.monitoring_contact_id)::int AS unique_users,
        COUNT(DISTINCT a.train_number)::int AS unique_trains_monitored,
        SUM(a.collected_amount) AS chart_subscription_amount_collected
      FROM activity a
      LEFT JOIN "ChartTimeAvailabilityTask" ctat ON ctat.journey_request_id = a.request_id
      WHERE TRUE
        ${start ? Prisma.sql`AND a.occurred_at >= ${start}` : Prisma.empty}
        ${end ? Prisma.sql`AND a.occurred_at < ${end}` : Prisma.empty}
      GROUP BY 1
      ORDER BY date ASC
    `;

    let runningCreated = 0;
    let runningDelivered = 0;
    let runningWhatsapp = 0;
    let runningEmail = 0;
    let runningCollected = 0;
    let peakCount = 0;
    let peakDate = '';

    const formattedRows = rawRows.map((row, idx) => {
      const created = Number(row.total_notifications_created);
      const delivered = Number(row.total_delivered);
      const whatsapp = Number(row.whatsapp_delivered);
      const email = Number(row.email_delivered);
      const collected = Number(row.chart_subscription_amount_collected ?? 0);

      const deliveryRate =
        created > 0 ? Number(((delivered / created) * 100).toFixed(2)) : 0;

      const prevCreated =
        idx > 0 ? Number(rawRows[idx - 1].total_notifications_created) : null;
      const periodChange = prevCreated !== null ? created - prevCreated : null;
      const growthPct =
        prevCreated && prevCreated > 0
          ? Number((((created - prevCreated) / prevCreated) * 100).toFixed(2))
          : null;

      runningCreated += created;
      runningDelivered += delivered;
      runningWhatsapp += whatsapp;
      runningEmail += email;
      runningCollected += collected;

      if (created > peakCount) {
        peakCount = created;
        peakDate = row.date;
      }

      return {
        date: row.date,
        totalNotificationsCreated: created,
        chartSubscriptionAmountCollected: collected,
        totalDelivered: delivered,
        whatsappDelivered: whatsapp,
        emailDelivered: email,
        deliveryRatePct: deliveryRate,
        uniqueUsers: Number(row.unique_users),
        uniqueTrainsMonitored: Number(row.unique_trains_monitored),
        dayOnDayChange: periodChange,
        periodChange,
        growthPercentageDoD: growthPct,
        growthPercentage: growthPct,
      };
    });

    const totalPeriods = formattedRows.length;
    const avgPerPeriod =
      totalPeriods > 0 ? Number((runningCreated / totalPeriods).toFixed(2)) : 0;
    const overallDeliveryRate =
      runningCreated > 0
        ? Number(((runningDelivered / runningCreated) * 100).toFixed(2))
        : 0;

    const monthlyRepeatUsersRaw = await this.prisma.$queryRaw<
      Array<{
        month: string;
        total_users: number;
        new_users: number;
        returning_users: number;
        repeat_users_in_month: number;
        single_alert_users: number;
        repeat_user_rate_pct: number | string;
        notifications_by_repeat_users: number;
        total_notifications: number;
      }>
    >`
      WITH user_first_seen AS (
        SELECT 
          monitoring_contact_id,
          DATE_TRUNC('month', MIN(created_at) AT TIME ZONE 'Asia/Kolkata')::date::text AS first_month
        FROM "JourneyMonitoringRequest"
        WHERE monitoring_contact_id IS NOT NULL
        GROUP BY 1
      ),
      user_monthly_activity AS (
        SELECT 
          DATE_TRUNC('month', jmr.created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS month,
          jmr.monitoring_contact_id,
          COUNT(*)::int AS notification_count,
          ufs.first_month
        FROM "JourneyMonitoringRequest" jmr
        JOIN user_first_seen ufs ON jmr.monitoring_contact_id = ufs.monitoring_contact_id
        GROUP BY 1, 2, 4
      )
      SELECT 
        month,
        COUNT(DISTINCT monitoring_contact_id)::int AS total_users,
        COUNT(DISTINCT CASE WHEN first_month = month THEN monitoring_contact_id END)::int AS new_users,
        COUNT(DISTINCT CASE WHEN first_month < month THEN monitoring_contact_id END)::int AS returning_users,
        COUNT(DISTINCT CASE WHEN notification_count > 1 THEN monitoring_contact_id END)::int AS repeat_users_in_month,
        COUNT(DISTINCT CASE WHEN notification_count = 1 THEN monitoring_contact_id END)::int AS single_alert_users,
        ROUND((COUNT(DISTINCT CASE WHEN notification_count > 1 THEN monitoring_contact_id END)::numeric / NULLIF(COUNT(DISTINCT monitoring_contact_id), 0)) * 100, 2) AS repeat_user_rate_pct,
        COALESCE(SUM(CASE WHEN notification_count > 1 THEN notification_count ELSE 0 END), 0)::int AS notifications_by_repeat_users,
        COALESCE(SUM(notification_count), 0)::int AS total_notifications
      FROM user_monthly_activity
      GROUP BY 1
      ORDER BY month DESC
    `;

    const monthlyRepeatUsers = monthlyRepeatUsersRaw.map((row) => {
      const repeatUsers = Number(row.repeat_users_in_month);
      const totalUsers = Number(row.total_users);
      const notificationsByRepeat = Number(row.notifications_by_repeat_users);
      const avgPerRepeatUser =
        repeatUsers > 0
          ? Number((notificationsByRepeat / repeatUsers).toFixed(1))
          : 0;

      return {
        month: row.month,
        totalUsers,
        newUsers: Number(row.new_users),
        returningUsers: Number(row.returning_users),
        repeatUsersInMonth: repeatUsers,
        singleAlertUsers: Number(row.single_alert_users),
        repeatUserRatePct: Number(row.repeat_user_rate_pct || 0),
        notificationsByRepeatUsers: notificationsByRepeat,
        totalNotifications: Number(row.total_notifications),
        avgNotificationsPerRepeatUser: avgPerRepeatUser,
      };
    });

    return {
      groupBy,
      dailyStats: formattedRows,
      stats: formattedRows,
      monthlyRepeatUsers,
      summary: {
        totalNotifications: runningCreated,
        totalCreated: runningCreated,
        totalDelivered: runningDelivered,
        totalWhatsappDelivered: runningWhatsapp,
        totalEmailDelivered: runningEmail,
        overallDeliveryRate,
        totalChartSubscriptionAmountCollected: runningCollected,
        totalDays: totalPeriods,
        totalPeriods,
        avgPerDay: avgPerPeriod,
        avgPerPeriod,
        peakDay: peakDate ? { date: peakDate, count: peakCount } : null,
        peakPeriod: peakDate ? { date: peakDate, count: peakCount } : null,
      },
    };
  }

  async resendTaskNotification(taskId: string): Promise<{
    sent: boolean;
    emailSent: boolean;
    whatsappSent: boolean;
    reason?: string;
  }> {
    const task = await this.prisma.chartTimeAvailabilityTask.findUnique({
      where: { id: taskId },
      include: { contact: true },
    });

    if (!task) {
      return {
        sent: false,
        emailSent: false,
        whatsappSent: false,
        reason: 'Task not found',
      };
    }

    if (task.status === 'failed' && task.retryCount < MAX_CHART_TASK_ATTEMPTS) {
      return {
        sent: false,
        emailSent: false,
        whatsappSent: false,
        reason: 'Chart check retries are not exhausted',
      };
    }

    const contact =
      task.contact ||
      (await this.prisma.journeyMonitorContact.findUnique({
        where: { journeyRequestId: task.journeyRequestId },
      }));

    if (!contact || (!contact.email && !contact.mobile)) {
      return {
        sent: false,
        emailSent: false,
        whatsappSent: false,
        reason: 'No contact information (email or mobile) found for task',
      };
    }

    if (task.status !== 'failed' && task.toStationCode && !task.resultPayload) {
      return {
        sent: false,
        emailSent: false,
        whatsappSent: false,
        reason: 'No result payload available to send notification',
      };
    }

    const status = await this.dispatchTaskNotification(task, contact);
    await this.prisma.chartTimeAvailabilityTask.update({
      where: { id: taskId },
      data: await this.notificationStateUpdate(task, contact, status),
    });

    const sent = status.emailSent || status.whatsappSent;
    return {
      sent,
      emailSent: status.emailSent,
      whatsappSent: status.whatsappSent,
      reason: sent
        ? undefined
        : status.emailSuppressed || status.whatsappSuppressed
          ? 'Notification suppressed: already sent or recipient unsubscribed'
          : 'Notification provider returned failure (check WhatsApp/Resend API status)',
    };
  }

  private async notificationStateUpdate(
    task: ChartTimeAvailabilityTask,
    contact: Parameters<typeof notificationTaskUpdate>[1],
    result: Parameters<typeof notificationTaskUpdate>[2],
  ): Promise<Prisma.ChartTimeAvailabilityTaskUpdateInput> {
    const payment = await this.prisma.chartAlertPayment.findFirst({
      where: { journeyRequestId: task.journeyRequestId, status: 'PAID' },
      select: { id: true },
    });
    return notificationTaskUpdate(
      task,
      contact,
      result,
      new Date(),
      notificationAttemptLimit(Boolean(payment)),
    );
  }

  private dispatchTaskNotification(
    task: ChartTimeAvailabilityTask,
    contact: { email?: string | null; mobile?: string | null },
  ) {
    const result = task.resultPayload as unknown as Service2CheckResult | null;
    if (task.status === 'failed' && result?.status !== 'success')
      return this.notificationService.notifyCheckFailed({ ...contact, task });
    if (task.toStationCode === '') {
      const chart = DateTime.fromJSDate(task.chartAt).setZone('Asia/Kolkata');
      return this.notificationService.notifyChartPrepared({
        ...contact,
        trainNumber: task.trainNumber,
        trainName: task.trainName,
        journeyDate: task.journeyDate,
        journeyRequestId: task.journeyRequestId,
        chartAt: task.chartAt,
        chartPreparationText: `${ordinalEnglish(chart.day)} ${chart.toFormat('MMM, hh:mm a')}`,
      });
    }
    return this.notificationService.notifyUser({
      ...contact,
      task,
      result: result ?? {
        status: 'failed',
        vacantBerth: { vbd: [], error: 'No saved availability result' },
      },
    });
  }

  async resendFailedWhatsAppNotifications(hours = 24): Promise<{
    found: number;
    resent: number;
    failed: number;
  }> {
    const sinceDate = new Date(Date.now() - hours * 60 * 60 * 1000);
    const cooldownBefore = new Date(
      Date.now() - NOTIFICATION_RETRY_INTERVAL_MS,
    );
    const cooldown: Prisma.ChartTimeAvailabilityTaskWhereInput = {
      OR: [
        { notificationLastAttemptAt: null },
        { notificationLastAttemptAt: { lte: cooldownBefore } },
      ],
    };
    // Resolve payment policy before pagination; exhausted free tasks must not
    // fill the batch ahead of paid tasks that still have retries remaining.
    const paidRows = await this.prisma.$queryRaw<
      Array<{ journey_request_id: string }>
    >`
      SELECT DISTINCT p.journey_request_id
      FROM chart_alert_payment p
      JOIN "ChartTimeAvailabilityTask" t ON t.journey_request_id = p.journey_request_id
      WHERE p.status = 'PAID'
        AND (
          t.status = 'completed'
          OR (t.status = 'failed' AND t.retry_count >= ${MAX_CHART_TASK_ATTEMPTS})
        )
        AND t.completed_at >= ${sinceDate} AND t.completed_at <= ${cooldownBefore}
    `;
    const paidJourneys = new Set(paidRows.map((row) => row.journey_request_id));
    const retryableChannels = (
      isPaid: boolean,
    ): Prisma.ChartTimeAvailabilityTaskWhereInput[] => {
      const maxAttempts = notificationAttemptLimit(isPaid);
      // Paid tasks exhausted under the former three-attempt policy can resume.
      const excludedStatuses = notificationTerminalStatuses(isPaid);
      return [
        {
          contact: { mobile: { not: null } },
          whatsappNotifiedAt: null,
          whatsappRetryCount: { lt: maxAttempts },
          OR: [
            { whatsappStatus: null },
            { whatsappStatus: { notIn: excludedStatuses } },
          ],
        },
        {
          contact: { email: { not: null } },
          emailNotifiedAt: null,
          emailRetryCount: { lt: maxAttempts },
          OR: [
            { emailStatus: null },
            { emailStatus: { notIn: excludedStatuses } },
          ],
        },
      ];
    };
    const tasks = await this.prisma.chartTimeAvailabilityTask.findMany({
      where: {
        chartAt: { lte: new Date() },
        completedAt: { gte: sinceDate, lte: cooldownBefore },
        AND: [
          cooldown,
          {
            OR: [
              { status: 'completed' },
              {
                status: 'failed',
                retryCount: { gte: MAX_CHART_TASK_ATTEMPTS },
              },
            ],
          },
        ],
        OR: [
          {
            journeyRequestId: { in: [...paidJourneys] },
            OR: retryableChannels(true),
          },
          {
            journeyRequestId: { notIn: [...paidJourneys] },
            OR: retryableChannels(false),
          },
        ],
      },
      include: {
        contact: true,
      },
      orderBy: { completedAt: 'asc' },
      take: 50,
    });

    const processTask = async (
      task: (typeof tasks)[number],
    ): Promise<'resent' | 'failed' | 'skipped'> => {
      const contact =
        task.contact ||
        (await this.prisma.journeyMonitorContact.findUnique({
          where: { journeyRequestId: task.journeyRequestId },
        }));

      if (!contact) return 'skipped';

      const isPaid = paidJourneys.has(task.journeyRequestId);
      const maxAttempts = notificationAttemptLimit(isPaid);
      const terminalStatuses = notificationTerminalStatuses(isPaid);
      const needsWhatsApp = Boolean(
        contact.mobile?.trim() &&
        !task.whatsappNotifiedAt &&
        (task.whatsappRetryCount ?? 0) < maxAttempts &&
        !terminalStatuses.includes(task.whatsappStatus ?? ''),
      );
      const needsEmail = Boolean(
        contact.email?.trim() &&
        !task.emailNotifiedAt &&
        (task.emailRetryCount ?? 0) < maxAttempts &&
        !terminalStatuses.includes(task.emailStatus ?? ''),
      );

      if (!needsWhatsApp && !needsEmail) return 'skipped';

      const selectedContact = {
        email: needsEmail ? contact.email : undefined,
        mobile: needsWhatsApp ? contact.mobile : undefined,
      };
      const claim = await this.prisma.chartTimeAvailabilityTask.updateMany({
        where: {
          id: task.id,
          status: { in: ['completed', 'failed'] },
          AND: [cooldown],
        },
        data: { notificationLastAttemptAt: new Date() },
      });
      if (!claim.count) return 'skipped';
      try {
        const status = await this.dispatchTaskNotification(
          task,
          selectedContact,
        );
        await this.prisma.chartTimeAvailabilityTask.update({
          where: { id: task.id },
          data: notificationTaskUpdate(
            task,
            selectedContact,
            status,
            new Date(),
            maxAttempts,
          ),
        });
        if (
          (needsWhatsApp &&
            !status.whatsappSent &&
            !status.whatsappSuppressed) ||
          (needsEmail && !status.emailSent && !status.emailSuppressed)
        )
          return 'failed';
        return status.whatsappSent || status.emailSent ? 'resent' : 'skipped';
      } catch (err) {
        this.logger.error(
          `Failed to resend notification for task ${task.id}`,
          err,
        );
        await this.prisma.chartTimeAvailabilityTask
          .update({
            where: { id: task.id },
            data: notificationTaskUpdate(
              task,
              selectedContact,
              {
                emailSent: false,
                whatsappSent: false,
              },
              new Date(),
              maxAttempts,
            ),
          })
          .catch((updateErr) =>
            this.logger.error(
              `Failed to update retry count for task ${task.id}`,
              updateErr,
            ),
          );
        return 'failed';
      }
    };

    const outcomes: Array<'resent' | 'failed' | 'skipped'> = [];
    let nextTaskIndex = 0;
    const workerCount = Math.min(
      tasks.length,
      boundedEnvInt('NOTIFICATION_RESEND_CONCURRENCY', 5, 1, 20),
    );
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (nextTaskIndex < tasks.length) {
          const task = tasks[nextTaskIndex++];
          outcomes.push(await processTask(task));
        }
      }),
    );

    return {
      found: tasks.length,
      resent: outcomes.filter((outcome) => outcome === 'resent').length,
      failed: outcomes.filter((outcome) => outcome === 'failed').length,
    };
  }

  /**
   * Get stations between from and to that have chart times, for the journey/stations endpoint.
   * Returns stationCode, stationName, chart one time, and optionally chart two time + day offset.
   */
  async getStationsWithChartTimesForRoute(params: {
    trainNumber: string;
    fromStationCode: string;
    toStationCode: string;
  }): Promise<
    Array<{
      stationCode: string;
      stationName: string;
      chartOneTime: string;
      chartOneDayOffset: number | null;
      chartTwoTime: string | null;
      chartTwoDayOffset: number | null;
    }>
  > {
    const fromCode = params.fromStationCode.trim().toUpperCase();
    const toCode = params.toStationCode.trim().toUpperCase();
    const trainNumber = params.trainNumber.trim();

    const scheduleResult = await this.irctc.getTrainSchedule(trainNumber);
    if (!scheduleResult.ok || !scheduleResult.schedule.stationList?.length) {
      return [];
    }
    const schedule = scheduleResult.schedule;

    const list = schedule.stationList as Array<{
      stationCode?: string;
      stationName?: string;
    }>;
    const codes = list
      .map((s) => String(s.stationCode ?? '').trim())
      .filter(Boolean);
    const fromIdx = codes.findIndex((c) => c === fromCode);
    const toIdx = codes.findIndex((c) => c === toCode);
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= toIdx) {
      return [];
    }

    const stationCodesInRoute = codes.slice(fromIdx, toIdx + 1);
    type ChartEntry = {
      chartOne: { time: string; dayOffset: number | null };
      chartTwo?: { time: string; dayOffset: number | null };
    };
    const chartTimesWithSecond =
      (await this.chartTime.getChartTimesWithSecondChartForTrain(
        trainNumber,
        stationCodesInRoute,
      )) as unknown as Map<string, ChartEntry>;

    const result: Array<{
      stationCode: string;
      stationName: string;
      chartOneTime: string;
      chartOneDayOffset: number | null;
      chartTwoTime: string | null;
      chartTwoDayOffset: number | null;
    }> = [];

    for (let i = fromIdx; i <= toIdx; i++) {
      const stationCode = codes[i];
      const entry = chartTimesWithSecond.get(stationCode);
      if (!entry) continue;

      const stationName = String(list[i]?.stationName ?? stationCode).trim();
      result.push({
        stationCode,
        stationName,
        chartOneTime: entry.chartOne.time,
        chartOneDayOffset: entry.chartOne.dayOffset,
        chartTwoTime: entry.chartTwo?.time ?? null,
        chartTwoDayOffset: entry.chartTwo?.dayOffset ?? 0,
      });
    }

    return result;
  }

  /**
   * Automatically subscribes the user for missing/uncovered journey legs (Use Case 1 & 2):
   * 1. If A->B is available but B->C is not available, subscribe for station B at B's chart time.
   * 2. If B->E is not available and chart for onward seats releases at remote station D, subscribe for station D.
   */
  async autoSubscribeForMissingLegs(params: {
    journeyRequestId: string;
    task: Pick<
      ChartTimeAvailabilityTask,
      | 'trainNumber'
      | 'trainName'
      | 'fromStationCode'
      | 'toStationCode'
      | 'journeyDate'
      | 'trainStartDate'
    >;
    result: Service2CheckResult;
    contact?: { email?: string | null; mobile?: string | null } | null;
  }): Promise<{ createdTaskIds: string[] }> {
    const { journeyRequestId, task, result, contact } = params;
    const email = contact?.email?.trim() || undefined;
    const mobile = contact?.mobile?.trim() || undefined;

    if (!email && !mobile) {
      return { createdTaskIds: [] };
    }

    const plan = result.bookingPlan ?? [];
    const stationScheduleList = result.trainSchedule?.stationList;

    const coverage = this.notificationService.extractJourneyLegCoverage({
      fromStationCode: task.fromStationCode,
      toStationCode: task.toStationCode,
      plan,
      stationScheduleList,
    });

    const uncoveredList = coverage.filter(
      (c): c is Extract<JourneyLegCoverage, { type: 'no_ticket' }> =>
        c.type === 'no_ticket',
    );

    if (uncoveredList.length === 0) {
      return { createdTaskIds: [] };
    }

    const createdTaskIds: string[] = [];
    const journeyDateStr =
      task.journeyDate instanceof Date
        ? task.journeyDate.toISOString().slice(0, 10)
        : String(task.journeyDate).slice(0, 10);

    let classCode = '3A';
    try {
      const origReq = await this.prisma.journeyMonitoringRequest.findUnique({
        where: { id: journeyRequestId },
      });
      if (origReq?.classCode) classCode = origReq.classCode;
    } catch {
      // ignore
    }

    for (const unc of uncoveredList) {
      const bStation = unc.fromCode;
      const eStation = unc.toCode;

      let targetStation = bStation;

      try {
        const meta = await this.chartTime.getChartMetaForTrainStation(
          task.trainNumber,
          bStation,
        );

        const remoteD =
          meta?.chartNextRemoteStation ||
          meta?.chartRemoteStation ||
          (result.composition?.nextRemote &&
          result.composition.nextRemote.trim().toUpperCase() !== bStation
            ? result.composition.nextRemote
            : undefined) ||
          (result.composition?.remote &&
          result.composition.remote.trim().toUpperCase() !== bStation
            ? result.composition.remote
            : undefined);

        if (remoteD) {
          targetStation = remoteD.trim().toUpperCase();
        }
      } catch {
        // fallback to bStation
      }

      // Avoid self-recursion if task already covers this exact sub-segment
      if (
        task.fromStationCode.trim().toUpperCase() === targetStation &&
        task.toStationCode.trim().toUpperCase() ===
          eStation.trim().toUpperCase()
      ) {
        continue;
      }

      const existingTask =
        await this.prisma.chartTimeAvailabilityTask.findFirst({
          where: {
            trainNumber: task.trainNumber,
            stationCode: targetStation,
            fromStationCode: targetStation,
            toStationCode: eStation,
            journeyDate: new Date(journeyDateStr),
            contact: {
              OR: [
                ...(email ? [{ email }] : []),
                ...(mobile ? [{ mobile }] : []),
              ],
            },
          },
        });

      if (existingTask) {
        continue;
      }

      try {
        const meta = await this.chartTime.getChartMetaForTrainStation(
          task.trainNumber,
          targetStation,
        );
        if (!meta?.chartOne) continue;
        const createRes = await this.createJourneyTasks({
          trainNumber: task.trainNumber,
          trainName: task.trainName || undefined,
          fromStationCode: targetStation,
          toStationCode: eStation,
          journeyDate: journeyDateStr,
          classCode,
          email,
          mobile,
          stationCodesToMonitor: [targetStation],
          chartTimeLocal: meta.chartOne.time,
          chartOneDayOffset: meta.chartOne.dayOffset ?? 0,
          ...(meta.chartTwo
            ? {
                chartTwoTimeLocal: meta.chartTwo.time,
                chartTwoDayOffset: meta.chartTwo.dayOffset ?? 0,
              }
            : {}),
        });

        if (createRes.tasks?.length > 0) {
          createdTaskIds.push(...createRes.tasks.map((t) => t.id));
        }
      } catch (createErr) {
        console.warn(
          `[journey] autoSubscribeForMissingLegs failed for train=${task.trainNumber} targetStation=${targetStation}:`,
          createErr instanceof Error ? createErr.message : String(createErr),
        );
      }
    }

    return { createdTaskIds };
  }
}
