import { randomUUID } from 'node:crypto';

export type FlightSearchRequest = {
  VendorID: 11;
  RequestId: string;
  Base: {
    Adults: 1;
    Authentication: {
      Password: '#Password#';
      UserName: '#UserName#';
      IpAddress: '#IpAddress#';
    };
    Cabin: 0;
    Childs: 0;
    EngineID: [1];
    FaresIndicatior: [12];
    FlightSearchDetails: Array<{
      BeginDate: string;
      Origin: string;
      Destination: string;
    }>;
    TraceId: '';
    Infants: 0;
    TripType: 0;
  };
  Segment: [];
  FlightKey: string;
  Data: string;
  CacheKey: string;
  ServerID: 1;
  IsTest: false;
  IsDirect: true;
};

const AUTHENTICATION = {
  Password: '#Password#',
  UserName: '#UserName#',
  IpAddress: '#IpAddress#',
} as const;

/** `30-Dec-2026` from an ISO calendar date, without local timezone shift. */
export function cacheKeyDate(isoDate: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).formatToParts(new Date(`${isoDate}T00:00:00.000Z`));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('day')}-${value('month')}-${value('year')}`;
}

export function buildFlightSearchRequest(
  origin: string,
  destination: string,
  date: string,
  requestId = randomUUID(),
): FlightSearchRequest {
  const [year, month, day] = date.split('-');
  const base = {
    Adults: 1 as const,
    Authentication: AUTHENTICATION,
    Cabin: 0 as const,
    Childs: 0 as const,
    EngineID: [1] as [1],
    FaresIndicatior: [12] as [12],
    FlightSearchDetails: [
      { BeginDate: date, Origin: origin, Destination: destination },
    ],
    TraceId: '' as const,
    Infants: 0 as const,
    TripType: 0 as const,
  };
  return {
    VendorID: 11,
    RequestId: requestId,
    Base: base,
    Segment: [],
    FlightKey: `${origin}_${destination}_${day}${month}${year}`,
    Data: JSON.stringify(base),
    CacheKey: `${origin}_${destination}_${cacheKeyDate(date)}_0`,
    ServerID: 1,
    IsTest: false,
    IsDirect: true,
  };
}

export const FLIGHT_SEARCH_HEADERS = {
  accept: 'application/json, text/javascript, */*; q=0.01',
  'content-type': 'application/json; charset=UTF-8',
  origin: 'https://tripmgt.in',
  referer: 'https://tripmgt.in/',
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
} as const;
