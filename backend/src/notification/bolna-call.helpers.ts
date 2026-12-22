import {
  isFilledPlanItem,
  type BookingPlanItem,
} from '../service2/service2.service';
import {
  firstPlannedClassCode,
  formatAvailabilitySeats,
  formatJourneyDateReadable,
  normalizeE164Mobile,
  parseAvailabilitySeatCount,
} from './notification.helpers';
import type { Service2CheckResult } from '../service2/service2.service';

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
  travel_class: string;
};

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
  if (counts.length > 0) {
    const min = Math.min(...counts);
    return `${min} ${min === 1 ? 'Seat' : 'Seats'}`;
  }
  return formatAvailabilitySeats(filled[0]?.availability) || 'available';
}

export function buildSeatsFoundCallUserData(params: {
  userName?: string | null;
  trainName?: string | null;
  trainNumber: string;
  journeyDate: Date | string;
  boardingStation: string;
  classCode?: string | null;
  result: Service2CheckResult;
}): BolnaCallUserData {
  const journeyDateStr =
    params.journeyDate instanceof Date
      ? params.journeyDate.toISOString().slice(0, 10)
      : String(params.journeyDate).slice(0, 10);
  return {
    user_name: params.userName?.trim() || 'there',
    available_seats: minAvailableSeatsLabel(params.result.bookingPlan),
    train_name: params.trainName?.trim() || params.trainNumber,
    train_number: params.trainNumber.trim(),
    journey_date: formatJourneyDateReadable(journeyDateStr),
    boarding_station: params.boardingStation.trim(),
    travel_class:
      firstPlannedClassCode(params.result) ||
      params.classCode?.trim().toUpperCase() ||
      'ANY',
  };
}
