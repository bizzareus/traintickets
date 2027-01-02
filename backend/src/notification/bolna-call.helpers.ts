import {
  isFilledPlanItem,
  type BookingPlanItem,
  type Service2CheckResult,
  type StructuredSeat,
} from '../service2/service2.service';
import {
  firstPlannedClassCode,
  formatJourneyDateReadable,
  normalizeE164Mobile,
  parseAvailabilitySeatCount,
} from './notification.helpers';

export const DEFAULT_BOLNA_AGENT_ID = 'de72d0a2-66be-4adc-824b-9bc6cebb0f44';
export const DEFAULT_BOLNA_FROM_PHONE = '+918064276144';

export function bolnaFromPhoneNumber(configured?: string | null): string {
  return configured?.trim() || DEFAULT_BOLNA_FROM_PHONE;
}

/** Customer-facing copy for chart emails when the subscriber opted in for a call. */
export function phoneCallEmailNotice(params: {
  fromPhone: string;
  times: string[];
}): string {
  const times = params.times.map((time) => time.trim()).filter(Boolean);
  const when =
    times.length === 0
      ? ' around chart preparation'
      : ` at ${times.join(' and ')}`;
  return `You will get a call from ${params.fromPhone.trim()}${when}.`;
}

export type BolnaCallUserData = {
  user_name: string;
  available_seats: string;
  train_name: string;
  train_number: string;
  journey_date: string;
  boarding_station: string;
  destination_station: string;
  travel_class: string;
  chart_label: string;
  coach_details: string;
  berth_count: string;
};

export const COACH_DETAILS_UNAVAILABLE =
  'Coach and berth numbers were not available when this call was placed. Ask them to check lastberth.com/chart-vacancy or the IRCTC chart for the latest coach map.';

const BERTH_TYPE_LABEL: Record<string, string> = {
  L: 'lower',
  LB: 'lower',
  M: 'middle',
  MB: 'middle',
  U: 'upper',
  UB: 'upper',
  SL: 'side lower',
  SU: 'side upper',
};

const MAX_SPOKEN_BERTHS = 8;

/** Spoken name only. Emails and the old "there" fallback stay silent. */
export function spokenCallUserName(name?: string | null): string {
  const trimmed = name?.trim() ?? '';
  if (!trimmed || /^there$/i.test(trimmed) || trimmed.includes('@')) return '';
  return trimmed;
}

export function chartLabel(chartNumber?: number | null): string {
  if (chartNumber === 2) return 'second chart';
  if (chartNumber === 1) return 'first chart';
  return 'chart';
}

export function hasRequiredCallDetails(
  data: Pick<
    BolnaCallUserData,
    | 'train_name'
    | 'train_number'
    | 'journey_date'
    | 'boarding_station'
    | 'destination_station'
    | 'travel_class'
    | 'chart_label'
    | 'available_seats'
  >,
): boolean {
  const filled = [
    data.train_name,
    data.train_number,
    data.journey_date,
    data.boarding_station,
    data.destination_station,
    data.travel_class,
    data.chart_label,
    data.available_seats,
  ].every((value) => value.trim().length > 0);
  return filled && /\d/.test(data.available_seats);
}

export function toBolnaE164(mobile: string): string {
  const digits = normalizeE164Mobile(mobile);
  return digits ? `+${digits}` : '';
}

export function minAvailableSeatsLabel(
  plan: BookingPlanItem[] | undefined,
): string {
  const filled = (plan ?? []).filter(isFilledPlanItem);
  const counts = filled
    .map((item) => parseAvailabilitySeatCount(item.availability))
    .filter((count): count is number => count != null);
  return counts.length > 0 ? String(Math.min(...counts)) : '';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function textField(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  return '';
}

function isVacantBerthNode(node: Record<string, unknown>): boolean {
  if (node.enable === false) return false;
  if (node.occupancy === true) return false;
  const splits = node.bsd;
  if (Array.isArray(splits) && splits.length > 0) {
    return splits.some((split) => asRecord(split)?.occupancy !== true);
  }
  return true;
}

function collectVacantBerths(
  node: unknown,
  inheritedCoach: string,
  out: { coach: string; berth: string; berthType: string }[],
): void {
  if (Array.isArray(node)) {
    for (const item of node) collectVacantBerths(item, inheritedCoach, out);
    return;
  }
  const rec = asRecord(node);
  if (!rec) return;
  const coach =
    textField(rec.coachName) || textField(rec.coach) || inheritedCoach;
  const berth = textField(rec.berthNo) || textField(rec.berth);
  if (coach && berth && isVacantBerthNode(rec)) {
    out.push({
      coach,
      berth,
      berthType: textField(rec.berthCode) || textField(rec.berthType),
    });
  }
  for (const value of Object.values(rec)) {
    if (value && typeof value === 'object') {
      collectVacantBerths(value, coach, out);
    }
  }
}

function spokenBerth(item: {
  coach: string;
  berth: string;
  berthType: string;
}): string {
  const type = BERTH_TYPE_LABEL[item.berthType.toUpperCase()];
  return type
    ? `${item.coach} berth ${item.berth} ${type}`
    : `${item.coach} berth ${item.berth}`;
}

/** Coach and berth summary the voice agent can read aloud. */
export function formatCoachDetails(params: {
  classCode: string;
  coaches?: { coachName: string; classCode: string; vacantBerths: number }[];
  vbd?: unknown[];
  structuredSeats?: StructuredSeat[];
}): string {
  const classCode = params.classCode.trim().toUpperCase();
  const berths: { coach: string; berth: string; berthType: string }[] = [];
  const seats = (params.structuredSeats ?? []).filter(
    (seat) =>
      !classCode ||
      classCode === 'ANY' ||
      !seat.class?.trim() ||
      seat.class.trim().toUpperCase() === classCode,
  );
  collectVacantBerths(seats, '', berths);
  collectVacantBerths(params.vbd ?? [], '', berths);
  const uniqueBerths = [
    ...new Map(
      berths.map((item) => [`${item.coach}:${item.berth}`, item]),
    ).values(),
  ];
  if (uniqueBerths.length > 0) {
    const spoken = uniqueBerths.slice(0, MAX_SPOKEN_BERTHS).map(spokenBerth);
    const extra = uniqueBerths.length - spoken.length;
    return extra > 0
      ? `${spoken.join(', ')}, and ${extra} more vacant berths`
      : spoken.join(', ');
  }

  const coaches = (params.coaches ?? []).filter(
    (coach) =>
      coach.vacantBerths > 0 &&
      (!classCode ||
        classCode === 'ANY' ||
        coach.classCode.trim().toUpperCase() === classCode),
  );
  if (coaches.length === 0) return COACH_DETAILS_UNAVAILABLE;
  return coaches
    .map(
      (coach) =>
        `${coach.coachName} has ${coach.vacantBerths} vacant ${
          coach.vacantBerths === 1 ? 'berth' : 'berths'
        }`,
    )
    .join(', ');
}

export function buildSeatsFoundCallUserData(params: {
  userName?: string | null;
  trainName?: string | null;
  trainNumber: string;
  journeyDate: Date | string;
  boardingStation: string;
  destinationStation?: string | null;
  classCode?: string | null;
  chartNumber?: number | null;
  coachDetails?: string | null;
  result: Service2CheckResult;
}): BolnaCallUserData {
  const journeyDateStr =
    params.journeyDate instanceof Date
      ? params.journeyDate.toISOString().slice(0, 10)
      : String(params.journeyDate).slice(0, 10);
  const availableSeats = minAvailableSeatsLabel(params.result.bookingPlan);
  const travelClass =
    firstPlannedClassCode(params.result) ||
    params.classCode?.trim().toUpperCase() ||
    'ANY';
  return {
    user_name: spokenCallUserName(params.userName),
    available_seats: availableSeats,
    train_name: params.trainName?.trim() || params.trainNumber,
    train_number: params.trainNumber.trim(),
    journey_date: formatJourneyDateReadable(journeyDateStr),
    boarding_station: params.boardingStation.trim(),
    destination_station: params.destinationStation?.trim() || '',
    travel_class: travelClass,
    chart_label: chartLabel(params.chartNumber),
    coach_details:
      params.coachDetails?.trim() ||
      formatCoachDetails({
        classCode: travelClass,
        coaches: params.result.composition?.cdd,
        vbd: params.result.vacantBerth?.vbd,
        structuredSeats: params.result.structuredSeats,
      }),
    berth_count: availableSeats,
  };
}
