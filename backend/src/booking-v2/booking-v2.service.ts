import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import moment from 'moment';
import {
  IrctcService,
  enrichScheduleStationDayCounts,
  type GetTrainScheduleResult,
} from '../irctc/irctc.service';
import { CacheService } from '../cache/cache.service';
import { InMemoryCacheService } from '../cache/in-memory-cache.service';
import { StationCacheService } from '../cache/station-cache.service';
import {
  BestTrainsRouteCache,
  bestTrainsCacheKey,
  type CachedBestTrain,
} from './best-trains-cache';
import {
  AlternatePathsRouteCache,
  alternatePathsCacheKey,
} from './alternate-paths-cache';
import type { RouteCacheRecord } from '../route-cache/route-cache.store';
import { DynamoDbSeatCacheService } from './dynamodb-seat-cache.service';
import { PostHogAnalyticsService } from '../common/posthog-analytics.service';
import {
  fetchWithTimeout,
  readResponseText,
} from '../common/fetch-with-timeout';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import { SharedWork } from '../common/shared-work';
import type { RouteCacheLookupResult } from './dynamodb-seat-cache.service';

export interface TrainSearchCacheOptions {
  source?: 'user' | 'warmer' | 'internal';
  /** Only authenticated admin callers may request an upstream refresh. */
  forceRefresh?: boolean;
}

const availabilityClient = createRetryingAxiosClient({
  retries: 3,
  serviceName: 'confirmtkt-availability',
  retryPost: true,
  retryDelayMs: 5_000,
  timeoutMs: 20_000,
  maxResponseBytes: 5 * 1024 * 1024,
});

export const confirmTktPnrClient = createRetryingAxiosClient({
  retries: 2,
  serviceName: 'confirmtkt-pnr',
  retryPost: true,
  retryDelayMs: 1_500,
  timeoutMs: 15_000,
  maxResponseBytes: 2 * 1024 * 1024,
});

export const rapidApiPnrClient = createRetryingAxiosClient({
  retries: 2,
  serviceName: 'rapidapi-pnr',
  timeoutMs: 10_000,
  maxResponseBytes: 2 * 1024 * 1024,
});
import {
  BOOKING_V2_ALTERNATE_PATH_CLASSES,
  BOOKING_V2_RAIL_API_AVAILABILITY_HEADERS,
  BOOKING_V2_RAIL_API_BASE,
  BOOKING_V2_RAIL_API_HEADERS,
  BOOKING_V2_MAX_STATIONS_OFFSET,
} from './booking-v2.constants';
import {
  collapsibleRealtimeRemainderEndpoints,
  extractAvlDayRow,
  filterDepartedTrainsFromSearchResponse,
  isLegConfirmed,
  isPastRailDate,
  legScheduleTiming,
  normalizeAndDedupeClassCodes,
  orderedDestinationIndices,
  parseScheduleDayCount,
  parseUpstreamAvailablityType,
  segmentAvailabilityCacheKey,
} from './booking-v2.utils';

/** Opaque upstream JSON key for vendor prediction text on availability day rows. */
const UPSTREAM_VENDOR_STATUS_KEY = Buffer.from(
  'Y29uZmlybVRrdFN0YXR1cw==',
  'base64',
).toString('utf8');

/** One class option for a confirmed leg — used in `confirmedClassOptions`. */
export type AlternatePathClassOption = {
  travelClass: string;
  railDataStatus: string | null;
  availablityStatus: string | null;
  predictionPercentage: string | null;
  availabilityDisplayName: string | null;
  fare: number | null;
};

export type AlternatePathLeg = {
  from: string;
  to: string;
  /** Confirmed booking segment vs. hop with no usable class — verify live on IRCTC. */
  segmentKind: 'confirmed' | 'check_realtime';
  /** Travel class when `segmentKind` is confirmed; null for check_realtime. */
  travelClass: string | null;
  railDataStatus: string | null;
  availablityStatus: string | null;
  predictionPercentage: string | null;
  availabilityDisplayName: string | null;
  fare: number | null;
  /**
   * All confirmed class options for this segment, sorted cheapest-first.
   * Populated only when `segmentKind` is `'confirmed'`.
   * When there is only one confirmed class this will have length 1.
   */
  confirmedClassOptions: AlternatePathClassOption[];
  /** From IRCTC schedule at boarding stop (HH:MM). */
  departureTime: string | null;
  /** From IRCTC schedule at alighting stop (HH:MM). */
  arrivalTime: string | null;
  /** Travel time for this leg when both clocks resolved (and `dayCount` when present). */
  durationMinutes: number | null;
  /** ISO date (YYYY-MM-DD) when the train departs this leg's boarding station. */
  boardingDate?: string;
  /** Day offset relative to train start date (0 = origin departure day, 1 = day 2...). */
  dayOffset?: number;
};

// ---------------------------------------------------------------------------
// Progress streaming
// ---------------------------------------------------------------------------

/** Granular events emitted during findAlternatePaths for real-time UI feedback. */
export type AlternatePathProgressEvent =
  | { type: 'schedule_ok'; trainName: string | null; stopCount: number }
  | { type: 'schedule_fail' }
  | { type: 'route_ok'; from: string; to: string; stopCount: number }
  | { type: 'route_fail'; from: string; to: string }
  | {
      type: 'hop_confirmed';
      from: string;
      to: string;
      travelClass: string;
      fare: number | null;
      hopIndex: number;
    }
  | { type: 'hop_unavailable'; from: string; to: string; hopIndex: number }
  | { type: 'train_departed'; from: string }
  | { type: 'probing_hop'; from: string; to: string; hopIndex: number }
  | {
      type: 'done';
      isComplete: boolean;
      legCount: number;
      totalFare: number | null;
    };

export type AlternatePathRemainderMergedSchedule = {
  from: string;
  to: string;
  departureTime: string | null;
  arrivalTime: string | null;
  durationMinutes: number | null;
};

export type FindAlternatePathsResult = {
  trainNumber: string;
  legs: AlternatePathLeg[];
  totalFare: number | null;
  /** Number of confirmed (bookable) legs — excludes check_realtime filler hops. */
  legCount: number;
  isComplete: boolean;
  stationCodesOnRoute: string[];
  /** Code → human-readable name for every station on the route (from IRCTC schedule). */
  stationNameMap: Record<string, string>;
  /** When the UI merges a realtime suffix, IRCTC schedule timing for that whole OD (DEE → BVI). */
  remainderMergedSchedule: AlternatePathRemainderMergedSchedule | null;
  /** Code and departure time (HH:MM) of the train's very first station. */
  trainOriginCode: string | null;
  trainOriginDepartureTime: string | null;
  /** Step-by-step trace for debugging (also logged with Logger). */
  debugLog: string[];
  trainStartDate?: string;
};

/**
 * Bookable legs only — `check_realtime` filler hops pad partial journeys
 * station-by-station and are not tickets. Backs the "Found N confirmed
 * tickets" copy via `legCount` / the `done` progress event.
 */
function countConfirmedLegs(
  legs: Pick<AlternatePathLeg, 'segmentKind'>[] | undefined | null,
): number {
  if (!legs) return 0;
  let n = 0;
  for (const l of legs) {
    if (l.segmentKind === 'confirmed') n++;
  }
  return n;
}

export type BookingV2TrainSearchRow = {
  trainNumber: string;
  trainName?: string;
  departureTime?: string;
  arrivalTime?: string;
  duration?: number;
  fromStnCode?: string;
  toStnCode?: string;
  avlClasses?: string[];
  availabilityCache?: Record<string, unknown>;
  trainStartDate?: string;
  cachedAlternatePath?: FindAlternatePathsResult | null;
};

export type BestTrainSearchInput = {
  from: string;
  to: string;
  date: string;
  quota?: string;
  acOnly?: boolean;
  classes?: string[];
  maxTrains?: number;
  trains?: BookingV2TrainSearchRow[];
  signal?: AbortSignal;
};

export type BestTrainScore = {
  originConfirmed: boolean;
  confirmedContiguousStationsFromOrigin: number;
  confirmedContiguousMinutesFromOrigin: number;
  totalConfirmedStations: number;
  totalConfirmedMinutes: number;
  longestConfirmedLegStations: number;
  longestConfirmedLegMinutes: number;
  isComplete: boolean;
  totalFare: number | null;
};

export type BestTrainCandidateResult = {
  train: BookingV2TrainSearchRow;
  alternatePath: FindAlternatePathsResult;
  score: BestTrainScore;
  rankReason: string;
};

export type BestTrainSearchResult = {
  from: string;
  to: string;
  date: string;
  acOnly: boolean;
  classes?: string[];
  totalTrainsFound: number;
  candidatesEvaluated: number;
  candidatesSkipped: number;
  results: BestTrainCandidateResult[];
};

export type BestTrainProgressEvent =
  | { type: 'search_start'; from: string; to: string; date: string }
  | {
      type: 'candidates_ready';
      totalTrainsFound: number;
      candidateCount: number;
    }
  | {
      type: 'train_started';
      trainNumber: string;
      trainName: string | null;
      index: number;
      total: number;
    }
  | {
      type: 'train_done';
      trainNumber: string;
      trainName: string | null;
      index: number;
      total: number;
      result: BestTrainCandidateResult | null;
      skippedReason?: string;
    }
  | { type: 'done'; resultCount: number; evaluatedCount: number };

type AvlDayRow = {
  availablityType?: number | string | null;
  availablityStatus?: string | null;
  vendorPredictionStatus?: string | null;
  predictionPercentage?: string | null;
  availabilityDisplayName?: string | null;
};

type SegmentProbeRow = {
  day: AvlDayRow | null;
  fare: number | null;
  fetchError?: string;
};

type SegmentBulkCacheState = {
  hits: Map<string, SegmentProbeRow>;
  fetchedKeys: Set<string>;
};

const SEGMENT_CACHE_GET_CHUNK_SIZE = 1000;

type MultiClassProbeResult = {
  perClass: SegmentProbeRow[];
  bestConfirmedClassIndex: number | null;
  /** First class with an availability row (for regret / realtime messaging). */
  displayRow: AvlDayRow | null;
  newlyFetched?: Array<{
    key: string;
    value: SegmentProbeRow;
    ttlMs?: number;
  }>;
};

/**
 * TTL for per-segment availability probes. The alternate-paths fan-out makes one
 * fetchAvailability call per (train, from, to, date, class, quota); caching the
 * small extracted result lets concurrent/repeat searches (and the every-6h cron)
 * reuse it instead of re-hitting the upstream. This cache was the #1 DB load
 * (millions of cache_entry writes) at the old 15m TTL, so it's now 6h — trading
 * some availability freshness for far less DB/IRCTC churn. Env-tunable via
 * BOOKING_V2_AVL_CACHE_TTL_MS (default 6h, max 24h).
 */
const AVL_SEGMENT_TTL_MS = (() => {
  const n = Number.parseInt(process.env.BOOKING_V2_AVL_CACHE_TTL_MS ?? '', 10);
  return Number.isFinite(n) && n >= 60_000 && n <= 24 * 60 * 60 * 1000
    ? n
    : 6 * 60 * 60 * 1000;
})();
const BEST_TRAIN_CONCURRENCY = 3;
/**
 * TTL for a precomputed best-train cache entry. 12h — comfortably longer than
 * the cron's 6h cadence + refresh threshold, so an entry is always still served
 * while it becomes refresh-eligible (even entries written late in a multi-route
 * run never expire before the next 6h run rewrites them).
 */
const BEST_TRAINS_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
/**
 * TTL for a cached per-train alternate-paths result. Shorter than the best-train
 * cache because these carry live seat availability (WL counts) that goes stale
 * faster. Env-tunable via BOOKING_V2_ALT_PATHS_CACHE_TTL_MS (default 6h).
 */
const ALT_PATHS_CACHE_TTL_MS = (() => {
  const n = Number.parseInt(
    process.env.BOOKING_V2_ALT_PATHS_CACHE_TTL_MS ?? '',
    10,
  );
  return Number.isFinite(n) && n >= 60_000 && n <= 24 * 60 * 60 * 1000
    ? n
    : 6 * 60 * 60 * 1000;
})();
/**
 * Cap concurrent origin-destination probes per hop in alternate-paths. The
 * previous unbounded Promise.all could fan out ~6 ODs × ~9 classes ≈ 54
 * concurrent IRCTC calls per hop, exhausting the DB pool / IRCTC rate limit and
 * driving p95 toward 70s. Classes have the same per-request limit; the shared
 * live-probe pool below also caps work across concurrent requests.
 */
const ALT_PATH_PROBE_CONCURRENCY = (() => {
  const n = Number.parseInt(process.env.ALT_PATH_PROBE_CONCURRENCY ?? '', 10);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? n : 6;
})();
const LIVE_PROBE_CONCURRENCY = (() => {
  const n = Number.parseInt(
    process.env.BOOKING_V2_LIVE_PROBE_CONCURRENCY ?? '',
    10,
  );
  return Number.isFinite(n) && n >= 1 && n <= 12 ? n : 6;
})();
const NON_AC_CLASS_CODES = new Set(['SL', '2S', 'GN', 'FC']);

function isAcClassCode(code: string): boolean {
  return !NON_AC_CLASS_CODES.has(code.trim().toUpperCase());
}

function parseRailClockMinutes(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const m = String(raw)
    .trim()
    .match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function normalizeTrainSearchRow(
  item: unknown,
): BookingV2TrainSearchRow | null {
  if (!item || typeof item !== 'object') return null;
  const r = item as Record<string, unknown>;
  const trainNumber = String((r.trainNumber as any) ?? '').trim();
  if (!trainNumber) return null;
  const avlClasses = Array.isArray(r.avlClasses)
    ? r.avlClasses
        .map((c) =>
          String(c ?? '')
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean)
    : undefined;
  const duration =
    typeof r.duration === 'number'
      ? r.duration
      : typeof r.duration === 'string'
        ? parseInt(r.duration, 10)
        : undefined;
  return {
    ...(item as BookingV2TrainSearchRow),
    trainNumber,
    trainName: String((r.trainName as any) ?? '').trim(),
    departureTime:
      typeof r.departureTime === 'string' ? r.departureTime : undefined,
    arrivalTime: typeof r.arrivalTime === 'string' ? r.arrivalTime : undefined,
    duration: Number.isFinite(duration) ? duration : undefined,
    fromStnCode:
      typeof r.fromStnCode === 'string'
        ? r.fromStnCode.trim().toUpperCase()
        : undefined,
    toStnCode:
      typeof r.toStnCode === 'string'
        ? r.toStnCode.trim().toUpperCase()
        : undefined,
    avlClasses,
    trainStartDate:
      typeof r.trainStartDate === 'string' ? r.trainStartDate : undefined,
  };
}

function extractTrainListRows(root: unknown): BookingV2TrainSearchRow[] {
  if (!root || typeof root !== 'object') return [];
  const data = (root as Record<string, unknown>).data;
  if (!data || typeof data !== 'object') return [];
  const list = (data as Record<string, unknown>).trainList;
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => normalizeTrainSearchRow(item))
    .filter((row): row is BookingV2TrainSearchRow => row != null);
}

function normalizeTrainRows(
  rows: BookingV2TrainSearchRow[] | undefined,
): BookingV2TrainSearchRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((item) => normalizeTrainSearchRow(item))
    .filter((row): row is BookingV2TrainSearchRow => row != null);
}

function limitBestTrainCandidates(
  rows: BookingV2TrainSearchRow[],
  maxTrains: number | undefined,
): BookingV2TrainSearchRow[] {
  if (typeof maxTrains !== 'number' || !Number.isFinite(maxTrains)) {
    return rows;
  }
  const n = Math.max(1, Math.floor(maxTrains));
  return rows.slice(0, n);
}

function compareBestTrainResults(
  a: BestTrainCandidateResult,
  b: BestTrainCandidateResult,
): number {
  const as = a.score;
  const bs = b.score;
  const confirmedHoursCmp =
    bs.confirmedContiguousMinutesFromOrigin -
    as.confirmedContiguousMinutesFromOrigin;
  if (confirmedHoursCmp !== 0) return confirmedHoursCmp;

  const boolCmp = Number(bs.originConfirmed) - Number(as.originConfirmed);
  if (boolCmp !== 0) return boolCmp;

  const ad = a.train.duration ?? Number.MAX_SAFE_INTEGER;
  const bd = b.train.duration ?? Number.MAX_SAFE_INTEGER;
  if (ad !== bd) return ad - bd;

  const af = as.totalFare ?? Number.POSITIVE_INFINITY;
  const bf = bs.totalFare ?? Number.POSITIVE_INFINITY;
  if (af !== bf) return af - bf;

  const longestMinutesCmp =
    bs.longestConfirmedLegMinutes - as.longestConfirmedLegMinutes;
  if (longestMinutesCmp !== 0) return longestMinutesCmp;

  const longestStationsCmp =
    bs.longestConfirmedLegStations - as.longestConfirmedLegStations;
  if (longestStationsCmp !== 0) return longestStationsCmp;

  const completeCmp = Number(bs.isComplete) - Number(as.isComplete);
  if (completeCmp !== 0) return completeCmp;

  const aDep =
    parseRailClockMinutes(a.train.departureTime) ?? Number.MAX_SAFE_INTEGER;
  const bDep =
    parseRailClockMinutes(b.train.departureTime) ?? Number.MAX_SAFE_INTEGER;
  return aDep - bDep;
}

export interface PnrStatusResponse {
  status?: boolean;
  message?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

interface InflightAlternatePath {
  promise: Promise<FindAlternatePathsResult>;
  controller: AbortController;
  subscribers: Set<(event: AlternatePathProgressEvent) => void | Promise<void>>;
  refCount: number;
}

@Injectable()
export class BookingV2Service {
  private readonly logger = new Logger(BookingV2Service.name);
  private readonly segmentWork = new SharedWork<SegmentProbeRow>(
    LIVE_PROBE_CONCURRENCY,
  );
  /** In-flight alternate-paths computations by cache key (single-flight deduplication). */
  private readonly altPathsInflight = new Map<string, InflightAlternatePath>();
  /** In-flight train searches by route and date (single-flight deduplication). */
  private readonly searchInflight = new Map<
    string,
    Promise<Record<string, unknown>>
  >();

  constructor(
    private readonly irctc: IrctcService,
    private readonly cache: CacheService,
    private readonly stationCache: StationCacheService,
    private readonly bestTrainsCache: BestTrainsRouteCache,
    private readonly altPathsCache: AlternatePathsRouteCache,
    private readonly dynamoDbSeatCache: DynamoDbSeatCacheService,
    private readonly posthogAnalytics: PostHogAnalyticsService,
  ) {}

  async getTrainSchedule(trainNumber: string) {
    return this.irctc.getTrainSchedule(trainNumber);
  }

  /** `YYYY-MM-DD`, `DD-MM-YYYY`, slashes, or other valid formats parsed to `DD-MM-YYYY`. */
  normalizeToRailApiDate(dateInput: string): string | null {
    const raw = String(dateInput ?? '')
      .trim()
      .replace(/\//g, '-');
    if (!raw) return null;

    const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoMatch) {
      const [, y, mo, d] = isoMatch;
      const formatted = `${d.padStart(2, '0')}-${mo.padStart(2, '0')}-${y}`;
      return moment(formatted, 'DD-MM-YYYY', true).isValid() ? formatted : null;
    }

    const dmyMatch = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (dmyMatch) {
      const [, d, mo, y] = dmyMatch;
      const formatted = `${d.padStart(2, '0')}-${mo.padStart(2, '0')}-${y}`;
      return moment(formatted, 'DD-MM-YYYY', true).isValid() ? formatted : null;
    }

    const m = moment(
      raw,
      [
        'D MMM YYYY',
        'DD MMM YYYY',
        'D MMMM YYYY',
        'DD MMMM YYYY',
        'MMM D, YYYY',
        'MMM DD, YYYY',
        'MMMM D, YYYY',
        'MMMM DD, YYYY',
      ],
      true,
    );
    return m.isValid() ? m.format('DD-MM-YYYY') : null;
  }

  /** Checks if a journey date is in the past in Asia/Kolkata (IST). */
  isPastDate(dateInput: string | null | undefined): boolean {
    return isPastRailDate(dateInput);
  }

  private normalizeAvlDayRow(r: Record<string, unknown>): AvlDayRow {
    const rawVendor = r[UPSTREAM_VENDOR_STATUS_KEY];
    const vendor =
      typeof rawVendor === 'string' && rawVendor.trim() !== ''
        ? rawVendor.trim()
        : null;
    return {
      availablityType: r.availablityType as AvlDayRow['availablityType'],
      availablityStatus:
        typeof r.availablityStatus === 'string' ? r.availablityStatus : null,
      vendorPredictionStatus: vendor,
      predictionPercentage:
        typeof r.predictionPercentage === 'string'
          ? r.predictionPercentage
          : null,
      availabilityDisplayName:
        typeof r.availabilityDisplayName === 'string'
          ? r.availabilityDisplayName.replace(
              /CURR_AVBL|CURR_AVL|CURR_AV/gi,
              'AVL',
            )
          : null,
    };
  }

  async searchStations(searchString: string): Promise<unknown> {
    const q = (searchString || '').trim();

    // DB-first: station_cache is the seeded source of truth for autocomplete.
    // A DB blip must not 500 the autocomplete — fall through to the ConfirmTkt
    // fallback (which returns [] on its own failure) instead of throwing.
    let cached: Awaited<ReturnType<StationCacheService['search']>> = [];
    try {
      cached = await this.stationCache.search(q);
    } catch (err) {
      this.logger.warn(
        `[booking-v2/stations] cache search failed q=${q.slice(0, 40)}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    if (cached.length > 0) {
      this.logger.debug(
        `[booking-v2/stations] source=cache q=${q.slice(0, 40)} count=${cached.length}`,
      );
      return { data: { stationList: cached } };
    }

    // Cache miss → ConfirmTkt station autocomplete.
    // Backfill the cache so the next lookup for this station is served from DB.
    const fromApi = await this.irctc.searchStationsViaConfirmTkt(q);
    this.logger.debug(
      `[booking-v2/stations] source=confirmtkt reason=cache_miss q=${q.slice(0, 40)} count=${fromApi.length}`,
    );
    if (fromApi.length > 0) {
      void this.stationCache
        .upsertMany(fromApi)
        .catch((e: unknown) =>
          this.logger.warn('[booking-v2/stations] cache upsert failed', e),
        );
    }
    return { data: { stationList: fromApi } };
  }

  async searchTrains(
    from: string,
    to: string,
    dateInput: string,
    classes?: string[],
    signal?: AbortSignal,
    options: TrainSearchCacheOptions = {},
  ): Promise<unknown> {
    const startTime = Date.now();
    const dateDdMmYyyy = this.normalizeToRailApiDate(dateInput);
    if (!dateDdMmYyyy) throw new Error('Invalid journey date');
    if (this.isPastDate(dateDdMmYyyy)) {
      throw new Error('Journey date cannot be in the past');
    }

    const [dd, mm, yyyy] = dateDdMmYyyy.split('-');
    const dateYmd = `${yyyy}-${mm}-${dd}`;
    const f = from.trim().toUpperCase();
    const t = to.trim().toUpperCase();

    const cacheLookup: RouteCacheLookupResult = options.forceRefresh
      ? { status: 'miss', value: null, layer: 'none' }
      : await this.dynamoDbSeatCache.getRouteCachedSearch(f, t, dateYmd);
    let coalesced = false;
    let succeeded = false;
    try {
      let rawSearch: Record<string, unknown>;
      if (cacheLookup.value) {
        rawSearch = cacheLookup.value;
      } else {
        // 2. Check if identical upstream request is already in-flight to prevent cache stampedes
        const flightKey = `${f}#${t}#${dateDdMmYyyy}`;
        let flightPromise = this.searchInflight.get(flightKey);

        if (flightPromise && !signal) {
          coalesced = true;
          this.logger.log(
            `[booking-v2/trains/search] Coalescing duplicate search request for ${flightKey}`,
          );
          rawSearch = await flightPromise;
        } else {
          flightPromise = (async () => {
            this.logger.log(
              `[booking-v2/trains/search] DynamoDB cache ${cacheLookup.status.toUpperCase()} for ${f}-${t} on ${dateYmd}, fetching live upstream`,
            );
            const liveResult = (await this.fetchTrainsFromUpstream(
              f,
              t,
              dateDdMmYyyy,
              signal,
            )) as Record<string, unknown>;

            // 3. Save to DynamoDB in background
            void this.dynamoDbSeatCache
              .saveRouteCachedSearch(f, t, dateYmd, liveResult)
              .catch((err) => {
                this.logger.warn(
                  `[booking-v2/trains/search] Failed to cache live search to DynamoDB: ${err instanceof Error ? err.message : String(err)}`,
                );
              });

            return liveResult;
          })();

          if (!signal) {
            this.searchInflight.set(flightKey, flightPromise);
          }

          try {
            rawSearch = await flightPromise;
          } finally {
            if (!signal) {
              this.searchInflight.delete(flightKey);
            }
          }
        }
      }

      // Enrichment is request-specific; never mutate the stored cache snapshot.
      const filtered = this.filterTrainSearchByClasses(
        structuredClone(rawSearch),
        classes,
      );
      if (options.source !== 'warmer') {
        await this.attachCachedAlternatePaths(
          filtered,
          f,
          t,
          dateDdMmYyyy,
          classes,
        );
      }
      succeeded = true;
      return filtered;
    } finally {
      this.posthogAnalytics.capture('seat_cache_search', {
        hit: Boolean(cacheLookup.value),
        status: cacheLookup.status,
        request_source: options.source ?? 'internal',
        cache_layer: cacheLookup.layer ?? 'none',
        cache_age_ms: cacheLookup.ageMs ?? null,
        miss_reason: options.forceRefresh
          ? 'forced_refresh'
          : (cacheLookup.missReason ?? null),
        coalesced,
        success: succeeded,
        from: f,
        to: t,
        route: `${f}-${t}`,
        journey_date: dateYmd,
        duration_ms: Date.now() - startTime,
        classes: classes ?? [],
      });
    }
  }

  /**
   * Enriches train search results with cached alternate-path split tickets if present
   * in the route caching store, allowing instant rendering for all cached trains.
   */
  async attachCachedAlternatePaths(
    filtered: unknown,
    from: string,
    to: string,
    dateDdMmYyyy: string,
    classes?: string[],
  ): Promise<void> {
    if (!filtered || typeof filtered !== 'object') return;
    const data = (filtered as Record<string, unknown>).data as
      Record<string, unknown> | undefined;
    if (
      !data ||
      !Array.isArray(data.trainList) ||
      data.trainList.length === 0
    ) {
      return;
    }

    const trainList = data.trainList as Record<string, unknown>[];

    try {
      // 1. Query all cached alternate paths for this route and date across all distinct route pairs
      const routePairs = new Set<string>();
      const normFrom = from.trim().toUpperCase();
      const normTo = to.trim().toUpperCase();
      routePairs.add(`${normFrom}#${normTo}`);
      for (const train of trainList) {
        if (!train || typeof train !== 'object') continue;
        const tFrom =
          String(train.fromStnCode ?? '')
            .trim()
            .toUpperCase() || normFrom;
        const tTo =
          String(train.toStnCode ?? '')
            .trim()
            .toUpperCase() || normTo;
        if (tFrom !== normFrom || tTo !== normTo) {
          routePairs.add(`${tFrom}#${tTo}`);
        }
      }

      const cachedBatch = await Promise.all(
        Array.from(routePairs).map((pair) => {
          const [pFrom, pTo] = pair.split('#');
          return this.altPathsCache.findByRouteAndDate(
            pFrom,
            pTo,
            dateDdMmYyyy,
            'GN',
          );
        }),
      );
      const cachedEntries = cachedBatch.flat();

      const cachedByTrain = new Map<string, FindAlternatePathsResult>();

      for (const entry of cachedEntries) {
        const { trainNumber, classKey, result } = entry;
        if (!result || !Array.isArray(result.legs)) {
          continue;
        }

        const hasStale = result.legs.some(
          (l) =>
            l.availablityStatus === 'TRAIN DEPARTED' ||
            l.availabilityDisplayName === 'Train Departed',
        );
        if (hasStale) continue;

        const confirmedCount = countConfirmedLegs(result.legs);

        const normalizedResult =
          result.legCount !== confirmedCount
            ? { ...result, legCount: confirmedCount }
            : result;

        if (classes && classes.length > 0) {
          const requestedKey = Array.from(
            new Set(classes.map((c) => c.toUpperCase())),
          )
            .sort()
            .join(',');
          if (classKey === requestedKey) {
            cachedByTrain.set(trainNumber, normalizedResult);
          } else if (!cachedByTrain.has(trainNumber)) {
            cachedByTrain.set(trainNumber, normalizedResult);
          }
        } else {
          if (classKey === 'ALL' || !cachedByTrain.has(trainNumber)) {
            cachedByTrain.set(trainNumber, normalizedResult);
          }
        }
      }

      // 2. Best-train route cache fallback if top train wasn't found in altPathsCache
      try {
        const bestRecord = await this.getCachedBestTrain(
          from,
          to,
          dateDdMmYyyy,
        );
        if (bestRecord?.value?.found === true) {
          const best = bestRecord.value;
          const trainNum = best.train?.trainNumber;
          if (
            trainNum &&
            !cachedByTrain.has(trainNum) &&
            best.legs?.length > 0
          ) {
            const confirmedCount = countConfirmedLegs(best.legs);
            if (confirmedCount > 0) {
              cachedByTrain.set(trainNum, {
                trainNumber: trainNum,
                legs: best.legs,
                totalFare: best.totalFare,
                legCount: confirmedCount,
                isComplete: best.isComplete,
                stationCodesOnRoute: [],
                stationNameMap: best.stationNames ?? {},
                remainderMergedSchedule: null,
                trainOriginCode: null,
                trainOriginDepartureTime: null,
                debugLog: [],
              });
            }
          }
        }
      } catch {
        /* best-effort fallback */
      }

      // 3. Attach cachedAlternatePath to trains that have cache hits
      for (const train of trainList) {
        if (!train || typeof train !== 'object') continue;
        const rawNum = train.trainNumber;
        const trainNumber =
          typeof rawNum === 'string'
            ? rawNum.trim()
            : typeof rawNum === 'number'
              ? String(rawNum)
              : '';
        const hit = cachedByTrain.get(trainNumber);
        if (hit) {
          train.cachedAlternatePath = hit;
        }
      }
    } catch (err) {
      this.logger.warn(
        `[booking-v2/trains/search] Failed attaching cached alternate paths: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  filterTrainSearchByClasses(raw: unknown, classes?: string[]): unknown {
    if (!classes || classes.length === 0) return raw;
    if (!raw || typeof raw !== 'object') return raw;
    const classesSet = new Set(
      classes
        .map((c) =>
          String(c ?? '')
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    );
    if (classesSet.size === 0) return raw;

    const rawObj = raw as Record<string, unknown>;
    const data = rawObj.data as Record<string, unknown> | undefined;
    if (!data || !Array.isArray(data.trainList)) return raw;

    const filteredTrainList: unknown[] = [];
    for (const trainItem of data.trainList) {
      if (!trainItem || typeof trainItem !== 'object') continue;
      const train = { ...(trainItem as Record<string, unknown>) };

      let hasMatchingClass = false;
      if (Array.isArray(train.avlClasses)) {
        const matchingAvl = (train.avlClasses as unknown[])
          .map((c) => (typeof c === 'string' ? c.trim().toUpperCase() : ''))
          .filter((c) => classesSet.has(c));
        if (matchingAvl.length > 0) {
          hasMatchingClass = true;
          train.avlClasses = matchingAvl;
        } else {
          train.avlClasses = [];
        }
      }

      if (
        train.availabilityCache &&
        typeof train.availabilityCache === 'object'
      ) {
        const filteredCache: Record<string, unknown> = {};
        for (const [cls, entry] of Object.entries(
          train.availabilityCache as Record<string, unknown>,
        )) {
          if (classesSet.has(cls.toUpperCase())) {
            filteredCache[cls] = entry;
            hasMatchingClass = true;
          }
        }
        train.availabilityCache = filteredCache;
      }

      if (hasMatchingClass) {
        filteredTrainList.push(train);
      }
    }

    return {
      ...rawObj,
      data: {
        ...data,
        trainList: filteredTrainList,
      },
    };
  }

  async findBestTrains(
    input: BestTrainSearchInput,
    onProgress?: (event: BestTrainProgressEvent) => void | Promise<void>,
    // When provided, per-segment availability probes read/write this cache
    // instead of the shared Postgres cache_entry (the cron passes an in-memory
    // one so a run never writes to the DB).
    segmentCache?: CacheService,
  ): Promise<BestTrainSearchResult> {
    const from = String(input.from ?? '')
      .trim()
      .toUpperCase();
    const to = String(input.to ?? '')
      .trim()
      .toUpperCase();
    const date = String(input.date ?? '').trim();
    const quota = String(input.quota ?? 'GN')
      .trim()
      .toUpperCase();
    const dateDdMmYyyy = this.normalizeToRailApiDate(date);
    if (!from || !to || !dateDdMmYyyy) {
      throw new Error('from, to, and valid date are required');
    }
    if (this.isPastDate(dateDdMmYyyy)) {
      throw new Error('Journey date cannot be in the past');
    }

    const acOnly = input.acOnly === true;
    const selectedClasses = normalizeAndDedupeClassCodes(input.classes ?? []);

    input.signal?.throwIfAborted();
    await onProgress?.({ type: 'search_start', from, to, date });
    let allTrains = normalizeTrainRows(input.trains);
    if (allTrains.length === 0) {
      const rawSearch = await this.searchTrains(
        from,
        to,
        date,
        undefined,
        input.signal,
      );
      allTrains = extractTrainListRows(rawSearch);
    }

    const candidates = limitBestTrainCandidates(allTrains, input.maxTrains);
    await onProgress?.({
      type: 'candidates_ready',
      totalTrainsFound: allTrains.length,
      candidateCount: candidates.length,
    });

    let evaluatedCount = 0;
    let skippedCount = 0;
    const results: BestTrainCandidateResult[] = [];

    await this.irctc.preloadTrainSchedules?.(
      candidates.map((c) => c.trainNumber),
    );

    await this.mapWithConcurrency(
      candidates,
      BEST_TRAIN_CONCURRENCY,
      async (train, index) => {
        input.signal?.throwIfAborted();
        const trainName = train.trainName?.trim() || null;
        await onProgress?.({
          type: 'train_started',
          trainNumber: train.trainNumber,
          trainName,
          index: index + 1,
          total: candidates.length,
        });

        const trainFrom = (train.fromStnCode ?? from).trim().toUpperCase();
        const trainTo = (train.toStnCode ?? to).trim().toUpperCase();
        const rawClasses =
          Array.isArray(train.avlClasses) && train.avlClasses.length > 0
            ? train.avlClasses
            : [...BOOKING_V2_ALTERNATE_PATH_CLASSES];
        const avlClasses = normalizeAndDedupeClassCodes(rawClasses);
        let classesForRequest = avlClasses;
        if (selectedClasses.length > 0) {
          classesForRequest = avlClasses.filter((c) =>
            selectedClasses.includes(c),
          );
        } else if (acOnly) {
          classesForRequest = avlClasses.filter(isAcClassCode);
        }

        if (
          (selectedClasses.length > 0 || acOnly) &&
          avlClasses.length > 0 &&
          classesForRequest.length === 0
        ) {
          skippedCount += 1;
          await onProgress?.({
            type: 'train_done',
            trainNumber: train.trainNumber,
            trainName,
            index: index + 1,
            total: candidates.length,
            result: null,
            skippedReason:
              selectedClasses.length > 0
                ? `No matching class (${selectedClasses.join(', ')}) listed for this train`
                : 'No AC classes listed for this train',
          });
          return;
        }

        try {
          const { result: alternatePath } = await this.findAlternatePathsCached(
            {
              trainNumber: train.trainNumber,
              from: trainFrom,
              to: trainTo,
              date,
              quota,
              avlClasses: classesForRequest,
              signal: input.signal,
            },
            undefined,
            segmentCache,
          );
          evaluatedCount += 1;
          const score = this.scoreBestTrainCandidate(alternatePath);
          const result: BestTrainCandidateResult = {
            train,
            alternatePath,
            score,
            rankReason: this.describeBestTrainScore(score, trainFrom, trainTo),
          };
          if (score.originConfirmed) {
            results.push(result);
          } else {
            skippedCount += 1;
          }
          await onProgress?.({
            type: 'train_done',
            trainNumber: train.trainNumber,
            trainName,
            index: index + 1,
            total: candidates.length,
            result: score.originConfirmed ? result : null,
            skippedReason: score.originConfirmed
              ? undefined
              : 'No confirmed ticket starts from the origin',
          });
        } catch (err) {
          input.signal?.throwIfAborted();
          skippedCount += 1;
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `[booking-v2/best-trains] train=${train.trainNumber} failed: ${message}`,
          );
          await onProgress?.({
            type: 'train_done',
            trainNumber: train.trainNumber,
            trainName,
            index: index + 1,
            total: candidates.length,
            result: null,
            skippedReason: message,
          });
        }
      },
    );

    results.sort(compareBestTrainResults);
    await onProgress?.({
      type: 'done',
      resultCount: results.length,
      evaluatedCount,
    });

    return {
      from,
      to,
      date,
      acOnly,
      classes: selectedClasses.length > 0 ? selectedClasses : undefined,
      totalTrainsFound: allTrains.length,
      candidatesEvaluated: evaluatedCount,
      candidatesSkipped: skippedCount,
      results,
    };
  }

  // -------------------------------------------------------------------------
  // Precomputed best-train cache (written by the leader-elected cron, read on
  // the request path). Read-only lookups never trigger a compute.
  // -------------------------------------------------------------------------

  /**
   * Read the cached best train for an OD+date, or null on miss/expiry. Pure cache
   * read — never computes. Returns the full record so callers get `cachedAt`.
   */
  async getCachedBestTrain(
    from: string,
    to: string,
    date: string,
  ): Promise<RouteCacheRecord<CachedBestTrain> | null> {
    const key = bestTrainsCacheKey(from, to, this.normalizeToRailApiDate(date));
    if (!key) return null;
    const record = await this.bestTrainsCache.getRecord(key);
    if (record) {
      this.logger.debug(
        `[best-trains-cache] HIT key=${key} found=${record.value.found} cachedAt=${record.cachedAt.toISOString()}`,
      );
    } else {
      this.logger.debug(`[best-trains-cache] MISS key=${key}`);
    }
    return record;
  }

  /**
   * Compute the best train for an OD+date via findBestTrains and store the trimmed
   * top candidate. Cron-only (expensive). Caches an explicit `found: false` marker
   * when no confirmed candidate exists so the request path shows the CTA rather
   * than treating it as an un-cached route. Returns the top train (or null) so
   * callers (the cron) can record what was updated.
   */
  async computeAndCacheBestTrain(
    from: string,
    to: string,
    date: string,
  ): Promise<{ found: boolean; trainNumber: string | null }> {
    const key = bestTrainsCacheKey(from, to, this.normalizeToRailApiDate(date));
    if (!key) throw new Error('from, to, and a valid date are required');

    // Cron-only path: run the scan's per-segment probes through an in-memory
    // cache so it never writes to the shared Postgres cache_entry (only the
    // final trimmed result is persisted, to route_caching). Protects the DB.
    const result = await this.findBestTrains(
      { from, to, date, acOnly: false },
      undefined,
      new InMemoryCacheService(),
    );
    const found = await this.cacheBestTrainResult(from, to, date, result);
    return { found, trainNumber: result.results[0]?.train.trainNumber ?? null };
  }

  /**
   * Persist the top candidate of an already-computed best-train result under the
   * route cache key. Shared by the cron and the live best-trains endpoint so a
   * real "Find best tickets" scan (full, non-AC) also warms the cache. Trims to
   * the small homepage payload; stores an explicit no-train marker when empty.
   * Best-effort: callers on the request path should not await/throw on this.
   */
  async cacheBestTrainResult(
    from: string,
    to: string,
    date: string,
    result: BestTrainSearchResult,
  ): Promise<boolean> {
    const key = bestTrainsCacheKey(from, to, this.normalizeToRailApiDate(date));
    if (!key) return false;

    const payload = this.buildBestTrainPayload(result);
    await this.bestTrainsCache.set(key, payload, BEST_TRAINS_CACHE_TTL_MS);
    this.logger.log(
      `[best-trains-cache] STORED key=${key} found=${payload.found}${
        payload.found ? ` train=${payload.train.trainNumber}` : ''
      } ttlMs=${BEST_TRAINS_CACHE_TTL_MS}`,
    );
    return payload.found;
  }

  /** Trim a full best-train result to the small homepage cache payload. */
  private buildBestTrainPayload(
    result: BestTrainSearchResult,
  ): CachedBestTrain {
    const top = result.results[0];
    if (!top) return { found: false };
    // Keep only the station names actually referenced by the legs, so the row
    // stays small but the UI can show "Name (CODE)" for each leg endpoint.
    const stationNames: Record<string, string> = {};
    const nameMap = top.alternatePath.stationNameMap ?? {};
    for (const leg of top.alternatePath.legs) {
      for (const code of [leg.from, leg.to]) {
        const c = code?.trim().toUpperCase();
        const name = c ? nameMap[c] : undefined;
        if (c && name && name.trim() && !stationNames[c]) {
          stationNames[c] = name.trim();
        }
      }
    }
    return {
      found: true,
      train: {
        trainNumber: top.train.trainNumber,
        trainName: top.train.trainName?.trim() || null,
        departureTime: top.train.departureTime ?? null,
        arrivalTime: top.train.arrivalTime ?? null,
      },
      legs: top.alternatePath.legs,
      stationNames,
      totalFare: top.alternatePath.totalFare,
      isComplete: top.alternatePath.isComplete,
      rankReason: top.rankReason,
    };
  }

  /**
   * Cron bulk path: compute the trimmed payload + cache key for a route WITHOUT
   * writing (segment probes run through an in-memory cache, so no cache_entry
   * writes). The cron collects these and writes them all in one bulk upsert via
   * bulkStoreBestTrains.
   */
  async computeBestTrainPayload(
    from: string,
    to: string,
    date: string,
  ): Promise<{ key: string; payload: CachedBestTrain } | null> {
    const key = bestTrainsCacheKey(from, to, this.normalizeToRailApiDate(date));
    if (!key) return null;
    const result = await this.findBestTrains(
      { from, to, date, acOnly: false },
      undefined,
      new InMemoryCacheService(),
    );
    return { key, payload: this.buildBestTrainPayload(result) };
  }

  /** Bulk-write precomputed best-train payloads in one upsert (cron path). */
  async bulkStoreBestTrains(
    items: Array<{ key: string; payload: CachedBestTrain }>,
  ): Promise<void> {
    if (items.length === 0) return;
    await this.bestTrainsCache.setMany(
      items.map((i) => ({ key: i.key, value: i.payload })),
      BEST_TRAINS_CACHE_TTL_MS,
    );
  }

  private scoreBestTrainCandidate(
    alternatePath: FindAlternatePathsResult,
  ): BestTrainScore {
    const route = alternatePath.stationCodesOnRoute.map((c) =>
      c.trim().toUpperCase(),
    );
    const routeIndex = new Map(route.map((code, i) => [code, i]));
    const origin = route[0] ?? null;
    let contiguousCursor = origin;
    let contiguousStations = 0;
    let contiguousMinutes = 0;
    let totalStations = 0;
    let totalMinutes = 0;
    let longestStations = 0;
    let longestMinutes = 0;
    let stillContiguous = true;

    for (const leg of alternatePath.legs) {
      if (leg.segmentKind !== 'confirmed') {
        stillContiguous = false;
        continue;
      }
      const from = leg.from.trim().toUpperCase();
      const to = leg.to.trim().toUpperCase();
      const fromIdx = routeIndex.get(from);
      const toIdx = routeIndex.get(to);
      const stationSpan =
        fromIdx != null && toIdx != null && toIdx > fromIdx
          ? toIdx - fromIdx
          : 0;
      const minutes =
        typeof leg.durationMinutes === 'number' && leg.durationMinutes > 0
          ? leg.durationMinutes
          : 0;

      totalStations += stationSpan;
      totalMinutes += minutes;
      longestStations = Math.max(longestStations, stationSpan);
      longestMinutes = Math.max(longestMinutes, minutes);

      if (stillContiguous && contiguousCursor === from && stationSpan > 0) {
        contiguousStations += stationSpan;
        contiguousMinutes += minutes;
        contiguousCursor = to;
      } else {
        stillContiguous = false;
      }
    }

    const firstLeg = alternatePath.legs[0];
    const originConfirmed =
      Boolean(origin) &&
      firstLeg?.segmentKind === 'confirmed' &&
      firstLeg.from.trim().toUpperCase() === origin;

    return {
      originConfirmed,
      confirmedContiguousStationsFromOrigin: contiguousStations,
      confirmedContiguousMinutesFromOrigin: contiguousMinutes,
      totalConfirmedStations: totalStations,
      totalConfirmedMinutes: totalMinutes,
      longestConfirmedLegStations: longestStations,
      longestConfirmedLegMinutes: longestMinutes,
      isComplete: alternatePath.isComplete,
      totalFare: alternatePath.totalFare,
    };
  }

  private describeBestTrainScore(
    score: BestTrainScore,
    from: string,
    to: string,
  ): string {
    if (!score.originConfirmed) {
      return `No confirmed ticket starts from ${from}.`;
    }
    const hours = Math.floor(score.confirmedContiguousMinutesFromOrigin / 60);
    const minutes = score.confirmedContiguousMinutesFromOrigin % 60;
    const duration =
      score.confirmedContiguousMinutesFromOrigin > 0
        ? `${hours > 0 ? `${hours}h ` : ''}${minutes}m`.trim()
        : 'the first confirmed segment';
    if (score.isComplete) {
      return `Confirmed from ${from} to ${to}, covering the full journey.`;
    }
    return `Confirmed from ${from} for ${score.confirmedContiguousStationsFromOrigin} station hop(s), about ${duration}.`;
  }

  private async mapWithConcurrency<T>(
    items: T[],
    concurrency: number,
    worker: (item: T, index: number) => Promise<void>,
  ): Promise<void> {
    let next = 0;
    const run = async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        await worker(items[index], index);
      }
    };
    const count = Math.max(1, Math.min(concurrency, items.length));
    await Promise.all(Array.from({ length: count }, run));
  }

  async fetchTrainsFromUpstream(
    from: string,
    to: string,
    dateDdMmYyyy: string,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (this.isPastDate(dateDdMmYyyy)) {
      throw new Error('Journey date cannot be in the past');
    }
    const params = new URLSearchParams({
      sourceStationCode: from.trim().toUpperCase(),
      destinationStationCode: to.trim().toUpperCase(),
      addAvailabilityCache: 'true',
      excludeMultiTicketAlternates: 'false',
      excludeBoostAlternates: 'false',
      sortBy: 'DEFAULT',
      dateOfJourney: dateDdMmYyyy,
      enableNearby: 'true',
      enableTG: 'true',
      tGPlan: 'CTG-A36',
      showTGPrediction: 'false',
      tgColor: 'DEFAULT',
      showPredictionGlobal: 'true',
      showNewAlternates: 'true',
      showNewAltText: 'true',
    });
    const url = `${BOOKING_V2_RAIL_API_BASE.trainsSearch}?${params}`;
    const res = await fetchWithTimeout(url, {
      headers: BOOKING_V2_RAIL_API_HEADERS,
      signal,
    });
    const text = await readResponseText(res, 5 * 1024 * 1024);
    if (!res.ok) {
      this.logger.warn(
        `[booking-v2/trains/search] upstream ${res.status} body=${text.slice(0, 200)}`,
      );
      throw new Error(`Train search failed: ${res.status}`);
    }
    try {
      const parsed = JSON.parse(text) as unknown;
      const sanitized = this.sanitizeVendorStatusKeys(parsed);
      return filterDepartedTrainsFromSearchResponse(sanitized);
    } catch {
      throw new Error('Train search: invalid JSON');
    }
  }

  /** Recursively expose `railDataStatus` instead of legacy vendor-only JSON keys. */
  private sanitizeVendorStatusKeys(node: unknown): unknown {
    if (node == null) return node;
    if (Array.isArray(node)) {
      return node.map((x) => this.sanitizeVendorStatusKeys(x));
    }
    if (typeof node !== 'object') return node;
    const legacyKey = Buffer.from(
      'Y29uZmlybVRrdFN0YXR1cw==',
      'base64',
    ).toString('utf8');
    const obj = node as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === legacyKey) {
        out.railDataStatus = this.sanitizeVendorStatusKeys(v);
        continue;
      }
      out[k] = this.sanitizeVendorStatusKeys(v);
    }
    return out;
  }

  async checkAvailability(
    trainNo: string,
    from: string,
    to: string,
    dateInput: string,
    travelClass: string,
    quota: string,
    signal?: AbortSignal,
  ): Promise<unknown> {
    signal?.throwIfAborted();
    const dateDdMmYyyy = this.normalizeToRailApiDate(dateInput);
    if (!dateDdMmYyyy) throw new Error('Invalid journey date');
    if (this.isPastDate(dateDdMmYyyy)) {
      throw new Error('Journey date cannot be in the past');
    }
    const params = new URLSearchParams({
      trainNo: String(trainNo).trim(),
      sourceStationCode: from.trim().toUpperCase(),
      destinationStationCode: to.trim().toUpperCase(),
      dateOfJourney: dateDdMmYyyy,
      quota: quota.trim().toUpperCase() || 'GN',
      travelClass: travelClass.trim().toUpperCase() || 'SL',
      enableTG: 'true',
      tGPlan: 'CTG-A36',
      showTGPrediction: 'false',
      tgColor: 'DEFAULT',
      showPredictionGlobal: 'true',
      showNewMealOptions: 'true',
      showNewAlternates: 'false',
      showNewAltText: 'true',
    });
    const url = `${BOOKING_V2_RAIL_API_BASE.fetchAvailability}?${params}`;
    try {
      const res = await availabilityClient.post<unknown>(url, '', {
        headers: BOOKING_V2_RAIL_API_AVAILABILITY_HEADERS,
        signal,
      });
      return res.data;
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const bodyText =
          typeof err.response?.data === 'string'
            ? err.response.data
            : JSON.stringify(err.response?.data ?? '');
        this.logger.warn(
          `[booking-v2/availability] upstream ${status ?? 'err'} train=${trainNo} ${from}-${to} body=${bodyText.slice(0, 200)}`,
        );
        throw new Error(
          `Availability request failed: ${status ?? err.message}`,
        );
      }
      throw err;
    }
  }

  /**
   * Cache-aware wrapper around findAlternatePaths, keyed by
   * route + train + class-set + date (see alternatePathsCacheKey). On a hit,
   * returns the stored result immediately (no IRCTC calls, no progress events);
   * on a miss, computes with progress and stores the result. Used by the
   * user-facing /alternate-paths endpoints so "Find in SL" / "Search all classes"
   * both populate and read the same route_caching table. `cached` tells the
   * caller which path was taken (for logging / client hints).
   */
  async findAlternatePathsCached(
    input: {
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      avlClasses?: string[];
      quota?: string;
      forceRefresh?: boolean;
      cacheOnly?: boolean;
      signal?: AbortSignal;
    },
    onProgress?: (event: AlternatePathProgressEvent) => void | Promise<void>,
    segmentCache?: CacheService,
  ): Promise<{ result: FindAlternatePathsResult; cached: boolean }> {
    const key = alternatePathsCacheKey(
      input.from,
      input.to,
      input.trainNumber,
      input.avlClasses,
      this.normalizeToRailApiDate(input.date),
      input.quota,
    );

    input.signal?.throwIfAborted();
    if (key && !input.forceRefresh) {
      const hit = await this.altPathsCache.get(key);
      if (hit) {
        const hasStaleTrainDeparted = hit.legs?.some(
          (l) =>
            l.availablityStatus === 'TRAIN DEPARTED' ||
            l.availabilityDisplayName === 'Train Departed',
        );
        if (!hasStaleTrainDeparted) {
          this.logger.debug(`[alt-paths-cache] HIT key=${key}`);
          // Normalize legacy entries stored before legCount excluded
          // check_realtime filler hops.
          const confirmedCount = countConfirmedLegs(hit.legs);
          const result =
            hit.legCount !== confirmedCount
              ? { ...hit, legCount: confirmedCount }
              : hit;
          return { result, cached: true };
        }
        this.logger.log(
          `[alt-paths-cache] IGNORED STALE HIT (contains Train Departed) key=${key}`,
        );
      }
      this.logger.debug(`[alt-paths-cache] MISS key=${key}`);
    }

    if (input.cacheOnly) {
      return {
        result: null as unknown as FindAlternatePathsResult,
        cached: false,
      };
    }

    // Single-flight: concurrent requests for the same uncached key share one
    // computation instead of each running the full probe fan-out. Progress events
    // are broadcast to all active subscribers, and cancellation is ref-counted.
    const inflight =
      key && !input.forceRefresh ? this.altPathsInflight.get(key) : undefined;
    if (inflight) {
      this.logger.log(`[alt-paths-cache] JOIN key=${key}`);
      if (onProgress) {
        inflight.subscribers.add(onProgress);
      }
      inflight.refCount += 1;

      const onCallerAbort = () => {
        if (onProgress) {
          inflight.subscribers.delete(onProgress);
        }
        inflight.refCount -= 1;
        if (inflight.refCount <= 0) {
          inflight.controller.abort();
        }
      };

      if (input.signal) {
        if (input.signal.aborted) {
          onCallerAbort();
          throw input.signal.reason ?? new Error('Aborted');
        }
        input.signal.addEventListener('abort', onCallerAbort, { once: true });
      }

      try {
        const result = await inflight.promise;
        input.signal?.throwIfAborted();
        return { result, cached: false };
      } finally {
        if (input.signal) {
          input.signal.removeEventListener('abort', onCallerAbort);
        }
      }
    }

    const controller = new AbortController();
    const subscribers = new Set<
      (event: AlternatePathProgressEvent) => void | Promise<void>
    >();
    if (onProgress) {
      subscribers.add(onProgress);
    }

    const sharedProgress = async (event: AlternatePathProgressEvent) => {
      for (const sub of subscribers) {
        try {
          await sub(event);
        } catch {
          // Ignore subscriber write error (e.g. client socket closed)
        }
      }
    };

    let entry: InflightAlternatePath | undefined;
    if (key && !input.forceRefresh) {
      entry = {
        controller,
        subscribers,
        refCount: 1,
        promise: null as unknown as Promise<FindAlternatePathsResult>,
      };
      this.altPathsInflight.set(key, entry);
    }

    const onCallerAbort = () => {
      if (entry) {
        if (onProgress) {
          entry.subscribers.delete(onProgress);
        }
        entry.refCount -= 1;
        if (entry.refCount <= 0) {
          entry.controller.abort();
        }
      } else {
        controller.abort();
      }
    };

    if (input.signal) {
      input.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    const progressHandler = onProgress ? sharedProgress : undefined;
    const computation = this.findAlternatePaths(
      { ...input, signal: controller.signal },
      progressHandler,
      segmentCache,
    );
    if (entry) {
      entry.promise = computation;
    }

    let result: FindAlternatePathsResult;
    try {
      result = await computation;
    } finally {
      if (input.signal) {
        input.signal.removeEventListener('abort', onCallerAbort);
      }
      if (key && !input.forceRefresh) {
        this.altPathsInflight.delete(key);
      }
    }

    if (key) {
      // Trim the (potentially large) debug trace before persisting.
      const toStore: FindAlternatePathsResult = { ...result, debugLog: [] };
      await this.altPathsCache.set(key, toStore, ALT_PATHS_CACHE_TTL_MS);
      this.logger.log(
        `[alt-paths-cache] STORED key=${key} legs=${result.legCount} complete=${result.isComplete} ttlMs=${ALT_PATHS_CACHE_TTL_MS}`,
      );

      // If best-trains route cache currently holds this train, keep it in sync
      try {
        const bestRecord = await this.getCachedBestTrain(
          input.from,
          input.to,
          input.date,
        );
        if (
          bestRecord?.value?.found === true &&
          bestRecord.value.train?.trainNumber === input.trainNumber
        ) {
          const bestKey = bestTrainsCacheKey(
            input.from,
            input.to,
            this.normalizeToRailApiDate(input.date),
          );
          if (bestKey) {
            const updatedBest: CachedBestTrain = {
              ...bestRecord.value,
              legs: result.legs,
              totalFare: result.totalFare,
              isComplete: result.isComplete,
            };
            await this.bestTrainsCache.set(
              bestKey,
              updatedBest,
              BEST_TRAINS_CACHE_TTL_MS,
            );
          }
        }
      } catch {
        /* best-effort */
      }
    }
    return { result, cached: false };
  }

  async findAlternatePaths(
    input: {
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      avlClasses?: string[];
      quota?: string;
      forceRefresh?: boolean;
      signal?: AbortSignal;
    },
    onProgress?: (event: AlternatePathProgressEvent) => void | Promise<void>,
    segmentCache?: CacheService,
  ): Promise<FindAlternatePathsResult> {
    input.signal?.throwIfAborted();
    const sharedProbeCache = new Map<string, MultiClassProbeResult>();
    const sharedSegmentState: SegmentBulkCacheState = {
      hits: new Map(),
      fetchedKeys: new Set(),
    };

    // Probe only the classes the train actually offers. When the caller didn't
    // supply avlClasses, resolve them once from the schedule cache so we
    // don't fan out across every possible class — cuts the per-request probe
    // count ~2-4x. Falls back to the full class list only if classes are unknown.
    if (!input.avlClasses || input.avlClasses.length === 0) {
      const trainClasses = await this.irctc.getTrainClasses(input.trainNumber);
      if (trainClasses.length > 0) {
        input = { ...input, avlClasses: trainClasses };
      }
    }

    // Each internal pass (direct + every ±station offset combo) emits its own
    // `done`. Suppress those — otherwise the client shows "Search complete" as
    // soon as the direct pass finishes, while the offset retries are still
    // running and the final result hasn't been sent. We emit a single `done`
    // at the true end (see `finish`). Non-`done` events still stream through so
    // the loader keeps showing progress across all passes.
    const passProgress: typeof onProgress = onProgress
      ? async (event) => {
          if (event.type !== 'done') await onProgress(event);
        }
      : undefined;
    const finish = async (
      result: FindAlternatePathsResult,
    ): Promise<FindAlternatePathsResult> => {
      input.signal?.throwIfAborted();
      // legCount is surfaced in the UI as "confirmed tickets", so it must
      // count only confirmed legs — not the check_realtime filler hops that
      // pad partial journeys station-by-station (those collapse into a single
      // "Not Available" card in the modal).
      const confirmedCount = countConfirmedLegs(result.legs);
      await onProgress?.({
        type: 'done',
        isComplete: result.isComplete,
        legCount: confirmedCount,
        totalFare: result.totalFare,
      });
      return { ...result, legCount: confirmedCount };
    };

    // 0. Pre-fetch schedule once for all passes (direct + offsets).
    // Failing fast here saves repeated failing attempts in offset loops.
    const sched = await Promise.resolve(
      this.irctc.getTrainSchedule(input.trainNumber),
    ).catch(() => undefined);
    input.signal?.throwIfAborted();
    if (sched && (!sched.ok || !sched.schedule?.stationList?.length)) {
      await onProgress?.({ type: 'schedule_fail' });
      return {
        trainNumber: input.trainNumber,
        legs: [],
        totalFare: null,
        legCount: 0,
        isComplete: false,
        stationCodesOnRoute: [],
        stationNameMap: {},
        trainOriginCode: null,
        trainOriginDepartureTime: null,
        remainderMergedSchedule: null,
        debugLog: [`IRCTC schedule: FAILED or empty (ok=${sched.ok})`],
      };
    }

    // 1. Try standard/direct route first (no offsets)
    const directResult = await this.findAlternatePathsInternal(
      input,
      passProgress,
      sharedProbeCache,
      segmentCache,
      sched,
      sharedSegmentState,
    );
    if (
      directResult.isComplete &&
      directResult.legs.length > 0 &&
      directResult.legs.every((l) => l.segmentKind === 'confirmed')
    ) {
      return finish(directResult);
    }

    // Short-circuit: if direct journey is already departed or cancelled, offset explorations are futile.
    const isDirectDepartedOrCancelled = directResult.legs.some((l) => {
      const s = (l.availablityStatus ?? '').toUpperCase();
      const d = (l.availabilityDisplayName ?? '').toUpperCase();
      return (
        s === 'TRAIN DEPARTED' ||
        d === 'TRAIN DEPARTED' ||
        s === 'TRAIN CANCELLED' ||
        d === 'TRAIN CANCELLED'
      );
    });
    if (isDirectDepartedOrCancelled) {
      return finish(directResult);
    }

    // 2. If direct is not fully confirmed, try offset fallbacks
    const maxOffset = BOOKING_V2_MAX_STATIONS_OFFSET;
    for (let offset = 1; offset <= maxOffset; offset++) {
      const combos = [
        { before: offset, after: 0 },
        { before: 0, after: offset },
        { before: offset, after: offset },
      ];

      let anySideConfirmed = false;
      for (const combo of combos) {
        input.signal?.throwIfAborted();
        // Skip combo (before && after) if neither single-side offset yielded any confirmed legs
        if (combo.before > 0 && combo.after > 0 && !anySideConfirmed) {
          continue;
        }

        const offsetResult = await this.findAlternatePathsInternal(
          {
            ...input,
            stationsBefore: combo.before,
            stationsAfter: combo.after,
          },
          passProgress,
          sharedProbeCache,
          segmentCache,
          sched,
          sharedSegmentState,
        );

        if (offsetResult.legs.some((l) => l.segmentKind === 'confirmed')) {
          anySideConfirmed = true;
        }

        if (
          offsetResult.isComplete &&
          offsetResult.legs.length > 0 &&
          offsetResult.legs.every((l) => l.segmentKind === 'confirmed')
        ) {
          return finish(offsetResult);
        }
      }
    }

    // 3. Fallback to standard result if no fully confirmed path is found with offsets
    return finish(directResult);
  }

  async findAlternatePathsInternal(
    input: {
      trainNumber: string;
      from: string;
      to: string;
      date: string;
      avlClasses?: string[];
      quota?: string;
      stationsBefore?: number;
      stationsAfter?: number;
      forceRefresh?: boolean;
      signal?: AbortSignal;
    },
    onProgress?: (event: AlternatePathProgressEvent) => void | Promise<void>,
    sharedProbeCache?: Map<string, MultiClassProbeResult>,
    segmentCache?: CacheService,
    cachedSched?: GetTrainScheduleResult,
    sharedSegmentState?: SegmentBulkCacheState,
  ): Promise<FindAlternatePathsResult> {
    input.signal?.throwIfAborted();
    const emit = async (ev: AlternatePathProgressEvent) => onProgress?.(ev);
    const trainNumber = String(input.trainNumber).trim();
    const from = String(input.from).trim().toUpperCase();
    const to = String(input.to).trim().toUpperCase();
    const quota = String(input.quota ?? 'GN')
      .trim()
      .toUpperCase();
    const dateDdMmYyyy = this.normalizeToRailApiDate(input.date);
    const debugLog: string[] = [];
    const logStep = (msg: string) => {
      debugLog.push(msg);
    };

    if (!trainNumber || !from || !to || !dateDdMmYyyy) {
      throw new Error('trainNumber, from, to, and valid date are required');
    }
    if (this.isPastDate(dateDdMmYyyy)) {
      throw new Error('Journey date cannot be in the past');
    }

    const fromTrain = normalizeAndDedupeClassCodes(input.avlClasses ?? []);
    const classes =
      fromTrain.length > 0 ? fromTrain : [...BOOKING_V2_ALTERNATE_PATH_CLASSES];

    logStep(
      `Start: ${from} → ${to} (offsets: before=${input.stationsBefore ?? 0}, after=${input.stationsAfter ?? 0}) | journeyDate=${input.date} (DD-MM-YYYY ${dateDdMmYyyy}) | probeClasses=${classes.join(',')} (${fromTrain.length ? 'from train avlClasses' : 'fallback list'}) quota=${quota}`,
    );

    const stationNameMap: Record<string, string> = {};

    const sched =
      cachedSched ?? (await this.irctc.getTrainSchedule(trainNumber));
    input.signal?.throwIfAborted();
    if (!sched.ok || !sched.schedule?.stationList?.length) {
      logStep(
        `IRCTC schedule: FAILED or empty (ok=${sched.ok}) — cannot list intermediate stops`,
      );
      await emit({ type: 'schedule_fail' });
      return {
        trainNumber,
        legs: [],
        totalFare: null,
        legCount: 0,
        isComplete: false,
        stationCodesOnRoute: [],
        stationNameMap,
        trainOriginCode: null,
        trainOriginDepartureTime: null,
        remainderMergedSchedule: null,
        debugLog,
      };
    }

    logStep(
      `IRCTC schedule: OK — ${sched.schedule.stationList.length} stops on full route (${sched.schedule.trainName ?? 'train'})`,
    );
    await emit({
      type: 'schedule_ok',
      trainName: sched.schedule.trainName ?? null,
      stopCount: sched.schedule.stationList.length,
    });

    const stationList = enrichScheduleStationDayCounts(
      sched.schedule.stationList,
    );

    // Build a code→name lookup from the full schedule (upper-cased keys).
    for (const st of stationList) {
      const code = String(st.stationCode ?? '')
        .trim()
        .toUpperCase();
      const name = String(st.stationName ?? '').trim();
      if (code && name) stationNameMap[code] = name;
    }

    // Find index of from and to in stationList to construct offset slice
    const codes = stationList
      .map((s) =>
        String(s.stationCode ?? '')
          .trim()
          .toUpperCase(),
      )
      .filter(Boolean);
    let fromIdx = -1;
    let toIdx = -1;
    for (let i = 0; i < codes.length; i++) {
      if (codes[i] === from) {
        for (let j = i + 1; j < codes.length; j++) {
          if (codes[j] === to) {
            fromIdx = i;
            toIdx = j;
            break;
          }
        }
        if (fromIdx !== -1) break;
      }
    }

    if (fromIdx < 0 || toIdx < 0) {
      logStep(
        `Route slice: FAILED — "${from}" or "${to}" not found in order on this train (or same station)`,
      );
      await emit({ type: 'route_fail', from, to });
      return {
        trainNumber,
        legs: [],
        totalFare: null,
        legCount: 0,
        isComplete: false,
        stationCodesOnRoute: [],
        stationNameMap,
        trainOriginCode: null,
        trainOriginDepartureTime: null,
        remainderMergedSchedule: null,
        debugLog,
      };
    }

    const startIdx = Math.max(0, fromIdx - (input.stationsBefore ?? 0));
    const endIdx = Math.min(
      stationList.length - 1,
      toIdx + (input.stationsAfter ?? 0),
    );
    const stations = codes.slice(startIdx, endIdx + 1);

    logStep(
      `Route slice: ${stations.length} stops from boarding to destination: ${stations.join(' → ')}`,
    );
    await emit({ type: 'route_ok', from, to, stopCount: stations.length });

    const legTim = (fromSt: string, toSt: string) =>
      legScheduleTiming(stationList, fromSt, toSt);

    const legs: AlternatePathLeg[] = [];
    let currentIdx = 0;
    const targetIdx = stations.length - 1;
    let hop = 0;
    const probeCache =
      sharedProbeCache ?? new Map<string, MultiClassProbeResult>();
    const segmentState: SegmentBulkCacheState = sharedSegmentState ?? {
      hits: new Map(),
      fetchedKeys: new Set(),
    };
    const isOffsetPass =
      (input.stationsBefore ?? 0) > 0 || (input.stationsAfter ?? 0) > 0;
    const maxIterations = Math.max(8, stations.length * 4);
    let iterations = 0;

    const boardingStopLine = stationList[fromIdx];
    const boardingDayCount =
      parseScheduleDayCount(boardingStopLine?.dayCount) ?? 1;
    const trainStartMoment = moment(dateDdMmYyyy, 'DD-MM-YYYY').subtract(
      boardingDayCount - 1,
      'days',
    );

    const cacheKey = (a: string, b: string, d: string) => `${a}|${b}|${d}`;
    const hopDateForIndex = (idx: number) => {
      const stopLine = stationList[startIdx + idx];
      const dayCount = parseScheduleDayCount(stopLine?.dayCount) ?? 1;
      return trainStartMoment
        .clone()
        .add(dayCount - 1, 'days')
        .format('DD-MM-YYYY');
    };
    const activeCache = segmentCache ?? this.cache;
    const persistSegmentWave = async (
      items: Array<{ key: string; value: SegmentProbeRow; ttlMs?: number }>,
    ) => {
      if (items.length === 0) return;
      for (const it of items) {
        segmentState.hits.set(it.key, it.value);
        segmentState.fetchedKeys.add(it.key);
      }
      if (typeof activeCache.setMany === 'function') {
        await activeCache.setMany(items).catch(() => undefined);
      } else {
        await Promise.all(
          items.map((it) =>
            activeCache.set(it.key, it.value, it.ttlMs).catch(() => undefined),
          ),
        );
      }
    };
    const prefetchSegmentsForHop = async (
      fromIdxInSlice: number,
      destOrder: number[],
      currentHop: number,
    ) => {
      if (input.forceRefresh) return;
      // Fast path on direct hop 1: query only the current origin wave so a
      // direct confirmation finishes with a single narrow cache lookup.
      // Once we advance past hop 1 or enter offset passes, prefetch all
      // remaining (i, j) pairs once to eliminate per-hop N+1 queries.
      const pairs: Array<[number, number[]]> =
        currentHop === 1 && !isOffsetPass
          ? [[fromIdxInSlice, destOrder]]
          : Array.from(
              { length: targetIdx - fromIdxInSlice },
              (_, offset): [number, number[]] => {
                const i = fromIdxInSlice + offset;
                return [i, orderedDestinationIndices(i, targetIdx)];
              },
            );

      const keysToFetch: string[] = [];
      const seenKeys = new Set<string>();
      for (const [i, dests] of pairs) {
        const iFrom = stations[i];
        const iDate = hopDateForIndex(i);
        for (const destIdx of dests) {
          if (probeCache.has(cacheKey(iFrom, stations[destIdx], iDate))) {
            continue;
          }
          for (const travelClass of classes) {
            const k = segmentAvailabilityCacheKey(
              trainNumber,
              iFrom,
              stations[destIdx],
              iDate,
              travelClass,
              quota,
            );
            if (!segmentState.fetchedKeys.has(k) && !seenKeys.has(k)) {
              seenKeys.add(k);
              keysToFetch.push(k);
            }
          }
        }
      }
      if (keysToFetch.length === 0) return;

      for (
        let start = 0;
        start < keysToFetch.length;
        start += SEGMENT_CACHE_GET_CHUNK_SIZE
      ) {
        input.signal?.throwIfAborted();
        const chunk = keysToFetch.slice(
          start,
          start + SEGMENT_CACHE_GET_CHUNK_SIZE,
        );
        for (const k of chunk) {
          segmentState.fetchedKeys.add(k);
        }
        const batchHits = await activeCache
          .getMany<SegmentProbeRow>(chunk)
          .catch(() => new Map<string, SegmentProbeRow>());
        for (const [k, v] of batchHits) {
          segmentState.hits.set(k, v);
        }
      }
    };

    while (currentIdx < targetIdx && iterations < maxIterations) {
      input.signal?.throwIfAborted();
      iterations += 1;
      hop += 1;
      const destOrder = orderedDestinationIndices(currentIdx, targetIdx);
      const waveLabels = destOrder.map(
        (i) => `${stations[currentIdx]}→${stations[i]}`,
      );
      logStep(
        `Hop ${hop}: at ${stations[currentIdx]} — parallel fetch (${destOrder.length} ODs × ${classes.length} classes), manual priority: ${waveLabels.join(' > ')}; first confirmed in this order wins`,
      );
      await emit({
        type: 'probing_hop',
        from: stations[currentIdx],
        to: stations[targetIdx],
        hopIndex: hop,
      });

      const probes = new Array<MultiClassProbeResult>(destOrder.length);
      const fromStn = stations[currentIdx];
      const fromStopLine = stationList[startIdx + currentIdx];
      const fromDayCount = parseScheduleDayCount(fromStopLine?.dayCount) ?? 1;
      const currentHopDate = hopDateForIndex(currentIdx);
      await prefetchSegmentsForHop(currentIdx, destOrder, hop);
      const cachedSegments = input.forceRefresh
        ? new Map<string, SegmentProbeRow>()
        : segmentState.hits;
      input.signal?.throwIfAborted();
      const newlyFetchedWave: Array<{
        key: string;
        value: SegmentProbeRow;
        ttlMs?: number;
      }> = [];
      try {
        await this.mapWithConcurrency(
          destOrder,
          ALT_PATH_PROBE_CONCURRENCY,
          async (destIdx, w) => {
            input.signal?.throwIfAborted();
            const toStn = stations[destIdx];
            const key = cacheKey(fromStn, toStn, currentHopDate);
            let probe = probeCache.get(key);
            if (!probe) {
              probe = await this.probeSegmentAllClasses(
                trainNumber,
                fromStn,
                toStn,
                currentHopDate,
                classes,
                quota,
                segmentCache,
                input.signal,
                cachedSegments,
                ...(input.forceRefresh ? [true] : []),
              );
              if (probe.newlyFetched?.length) {
                newlyFetchedWave.push(...probe.newlyFetched);
              }
              probeCache.set(key, probe);
            }
            probes[w] = probe;
          },
        );
      } finally {
        // One DB write for the entire OD × class wave, eliminating N+1 queries.
        await persistSegmentWave(newlyFetchedWave);
      }

      // If the direct journey (from → to) was already departed or cancelled,
      // exploring intermediate stops or offset fallbacks on this train is futile.
      const directProbe = probes[0];
      if (
        currentIdx === 0 &&
        (input.stationsBefore ?? 0) === 0 &&
        directProbe &&
        this.isProbeTrainDepartedOrCancelled(directProbe)
      ) {
        const isCancelled =
          directProbe.displayRow?.availablityStatus === 'TRAIN CANCELLED' ||
          directProbe.perClass.some(
            (p) => p.day?.availablityStatus === 'TRAIN CANCELLED',
          );
        const statusText = isCancelled ? 'TRAIN CANCELLED' : 'TRAIN DEPARTED';
        const displayText = isCancelled ? 'Train Cancelled' : 'Train Departed';

        logStep(
          `Pre-check: ${trainNumber} is ${statusText} from ${from} (${displayText})`,
        );
        if (!isCancelled) {
          await emit({ type: 'train_departed', from });
        }
        await emit({
          type: 'done',
          isComplete: false,
          legCount: 0,
          totalFare: null,
        });

        const legBoardingDate = trainStartMoment
          .clone()
          .add(boardingDayCount - 1, 'days')
          .format('YYYY-MM-DD');

        return {
          trainNumber,
          legs: [
            {
              from,
              to,
              segmentKind: 'check_realtime',
              travelClass: null,
              railDataStatus: statusText,
              availablityStatus: statusText,
              predictionPercentage: null,
              availabilityDisplayName: displayText,
              fare: null,
              confirmedClassOptions: [],
              ...legTim(from, to),
              boardingDate: legBoardingDate,
              dayOffset: boardingDayCount - 1,
            },
          ],
          totalFare: null,
          legCount: 0,
          isComplete: false,
          stationCodesOnRoute: stations,
          stationNameMap,
          remainderMergedSchedule: null,
          trainOriginCode:
            stationList[0]?.stationCode?.trim().toUpperCase() || null,
          trainOriginDepartureTime: stationList[0]?.departureTime ?? null,
          debugLog,
          trainStartDate: trainStartMoment.format('YYYY-MM-DD'),
        };
      }

      let chosenDestIdx: number | null = null;
      let chosenProbe: MultiClassProbeResult | null = null;
      for (let w = 0; w < destOrder.length; w++) {
        const destIdx = destOrder[w];
        const toStn = stations[destIdx];
        const probe = probes[w];
        logStep(this.formatMultiClassProbeLine(fromStn, toStn, probe, classes));
        if (probe.bestConfirmedClassIndex != null) {
          chosenDestIdx = destIdx;
          chosenProbe = probe;
          break;
        }
      }

      if (
        chosenDestIdx != null &&
        chosenProbe != null &&
        chosenProbe.bestConfirmedClassIndex != null
      ) {
        const bc = chosenProbe.bestConfirmedClassIndex;
        const picked = chosenProbe.perClass[bc];
        const day = picked.day;
        logStep(
          `Hop ${hop}: CHOSEN ${stations[currentIdx]} → ${stations[chosenDestIdx]} | class=${classes[bc]}${picked.fare != null ? ` fare ₹${picked.fare}` : ''}`,
        );
        await emit({
          type: 'hop_confirmed',
          from: stations[currentIdx],
          to: stations[chosenDestIdx],
          travelClass: classes[bc],
          fare: picked.fare,
          hopIndex: hop,
        });
        const chosenFromStopLine = stationList[startIdx + currentIdx];
        const chosenFromDayCount =
          parseScheduleDayCount(chosenFromStopLine?.dayCount) ?? 1;
        const chosenLegBoardingDate = trainStartMoment
          .clone()
          .add(chosenFromDayCount - 1, 'days')
          .format('YYYY-MM-DD');

        legs.push({
          from: stations[currentIdx],
          to: stations[chosenDestIdx],
          segmentKind: 'confirmed',
          travelClass: classes[bc],
          railDataStatus: day ? String(day.vendorPredictionStatus ?? '') : null,
          availablityStatus: day ? String(day.availablityStatus ?? '') : null,
          predictionPercentage: day
            ? String(day.predictionPercentage ?? '')
            : null,
          availabilityDisplayName: day
            ? String(day.availabilityDisplayName ?? '')
            : null,
          fare: picked.fare,
          confirmedClassOptions: this.buildConfirmedClassOptions(
            chosenProbe.perClass,
            classes,
          ),
          ...legTim(stations[currentIdx], stations[chosenDestIdx]),
          boardingDate: chosenLegBoardingDate,
          dayOffset: chosenFromDayCount - 1,
        });
        currentIdx = chosenDestIdx;
        continue;
      }

      const nextIdx = currentIdx + 1;
      if (nextIdx > targetIdx) {
        logStep(`Hop ${hop}: cannot advance past ${stations[targetIdx]}`);
        break;
      }

      const bridgeLegBoardingDate = trainStartMoment
        .clone()
        .add(fromDayCount - 1, 'days')
        .format('YYYY-MM-DD');
      const toStn = stations[nextIdx];
      const key = cacheKey(fromStn, toStn, currentHopDate);
      let bridge = probeCache.get(key);
      if (!bridge) {
        bridge = await this.probeSegmentAllClasses(
          trainNumber,
          fromStn,
          toStn,
          currentHopDate,
          classes,
          quota,
          segmentCache,
          input.signal,
          cachedSegments,
          input.forceRefresh ?? false,
        );
        if (bridge.newlyFetched?.length) {
          await persistSegmentWave(bridge.newlyFetched);
        }
        probeCache.set(key, bridge);
      }
      logStep(
        `Hop ${hop}: no confirmed segment in destination order — bridge ${fromStn} → ${toStn} (check realtime)`,
      );
      logStep(this.formatMultiClassProbeLine(fromStn, toStn, bridge, classes));
      await emit({
        type: 'hop_unavailable',
        from: fromStn,
        to: toStn,
        hopIndex: hop,
      });

      if (bridge.bestConfirmedClassIndex != null) {
        const bc: number = bridge.bestConfirmedClassIndex;
        const picked = bridge.perClass[bc];
        const day = picked.day;
        logStep(
          `Hop ${hop}: bridge segment is confirmed in ${classes[bc]}${picked.fare != null ? ` fare ₹${picked.fare}` : ''}`,
        );
        await emit({
          type: 'hop_confirmed',
          from: fromStn,
          to: toStn,
          travelClass: classes[bc],
          fare: picked.fare,
          hopIndex: hop,
        });
        legs.push({
          from: fromStn,
          to: toStn,
          segmentKind: 'confirmed',
          travelClass: classes[bc],
          railDataStatus: day ? String(day.vendorPredictionStatus ?? '') : null,
          availablityStatus: day ? String(day.availablityStatus ?? '') : null,
          predictionPercentage: day
            ? String(day.predictionPercentage ?? '')
            : null,
          availabilityDisplayName: day
            ? String(day.availabilityDisplayName ?? '')
            : null,
          fare: picked.fare,
          confirmedClassOptions: this.buildConfirmedClassOptions(
            bridge.perClass,
            classes,
          ),
          ...legTim(fromStn, toStn),
          boardingDate: bridgeLegBoardingDate,
          dayOffset: fromDayCount - 1,
        });
      } else {
        const disp = bridge.displayRow;
        legs.push({
          from: fromStn,
          to: toStn,
          segmentKind: 'check_realtime',
          travelClass: null,
          railDataStatus: disp
            ? String(disp.vendorPredictionStatus ?? '')
            : null,
          availablityStatus: disp ? String(disp.availablityStatus ?? '') : null,
          predictionPercentage: disp
            ? String(disp.predictionPercentage ?? '')
            : null,
          availabilityDisplayName: disp
            ? String(disp.availabilityDisplayName ?? '')
            : null,
          fare: null,
          confirmedClassOptions: [],
          ...legTim(fromStn, toStn),
          boardingDate: bridgeLegBoardingDate,
          dayOffset: fromDayCount - 1,
        });
      }
      currentIdx = nextIdx;
    }

    const confirmedLegs = legs.filter((l) => l.segmentKind === 'confirmed');
    const totalFare =
      confirmedLegs.length > 0 &&
      confirmedLegs.every((l) => typeof l.fare === 'number')
        ? confirmedLegs.reduce((s, l) => s + (l.fare ?? 0), 0)
        : null;

    const hasRealtime = legs.some((l) => l.segmentKind === 'check_realtime');
    const isComplete =
      !hasRealtime &&
      legs.length > 0 &&
      legs[legs.length - 1].to === stations[targetIdx];

    if (currentIdx < targetIdx) {
      logStep(
        `Stopped before final stop ${stations[targetIdx]} (still at ${stations[currentIdx]} after ${iterations} iteration(s))`,
      );
    }

    logStep(
      `Done: isComplete=${isComplete} legs=${legs.length} confirmed=${confirmedLegs.length}${totalFare != null ? ` totalFare=₹${totalFare}` : ''}`,
    );
    // legCount backs the "Found N confirmed tickets" copy, so it counts only
    // confirmed legs — realtime filler hops are not bookable tickets.
    await emit({
      type: 'done',
      isComplete,
      legCount: confirmedLegs.length,
      totalFare,
    });

    const journeyDest = stations[targetIdx] ?? to;
    const remainderEp = collapsibleRealtimeRemainderEndpoints(
      legs,
      journeyDest,
    );
    const remainderMergedSchedule: AlternatePathRemainderMergedSchedule | null =
      remainderEp != null
        ? {
            from: remainderEp.from,
            to: remainderEp.to,
            ...legScheduleTiming(stationList, remainderEp.from, remainderEp.to),
          }
        : null;

    return {
      trainNumber,
      legs,
      totalFare,
      legCount: confirmedLegs.length,
      isComplete,
      stationCodesOnRoute: stations,
      stationNameMap,
      remainderMergedSchedule,
      trainOriginCode:
        stationList[0]?.stationCode?.trim().toUpperCase() || null,
      trainOriginDepartureTime: stationList[0]?.departureTime ?? null,
      debugLog,
      trainStartDate: trainStartMoment.format('YYYY-MM-DD'),
    };
  }

  /** One-line per segment: each probed class with the availability snapshot used. */
  private formatMultiClassProbeLine(
    fromStn: string,
    toStn: string,
    probe: MultiClassProbeResult,
    classCodes: readonly string[],
  ): string {
    const parts = classCodes.map((code, i) => {
      const p = probe.perClass[i];
      const label = p ? this.formatPerClassAvailabilityLabel(p) : 'missing';
      return `${code} (${label})`;
    });
    const best = probe.bestConfirmedClassIndex;
    const bestStr =
      best != null && classCodes[best]
        ? ` | picked ${classCodes[best]}`
        : ' | no confirmed class';
    return `  ${fromStn} → ${toStn} — ${parts.join(', ')}${bestStr}`;
  }

  /** Human-readable label from one fetchAvailability row (debug / UI). */
  private formatPerClassAvailabilityLabel(row: SegmentProbeRow): string {
    if (row.fetchError) {
      const m = row.fetchError.trim();
      return m.length > 28 ? `${m.slice(0, 25)}…` : m;
    }
    if (!row.day) {
      return 'no row';
    }
    const day = row.day;
    const disp = String(day.availabilityDisplayName ?? '').trim();
    const st = String(day.availablityStatus ?? '').trim();
    const ct = String(day.vendorPredictionStatus ?? '').trim();
    const at = parseUpstreamAvailablityType(day.availablityType);

    if (at === 3) {
      return disp ? `Waiting (${this.shortenDebugLabel(disp, 20)})` : 'Waiting';
    }
    if (at === 1) {
      return disp ? this.shortenDebugLabel(disp, 24) : 'Available';
    }

    if (isLegConfirmed(day)) {
      if (disp) return this.shortenDebugLabel(disp, 24);
      if (st.toUpperCase().startsWith('AVAILABLE')) {
        const tail = st
          .replace(/^AVAILABLE/i, '')
          .replace(/^[-#]/, '')
          .slice(0, 14);
        return tail ? `Avail ${tail}` : 'Available';
      }
      return ct ? this.shortenDebugLabel(ct, 24) : 'Confirmed';
    }

    const du = disp.toUpperCase();
    const su = st.toUpperCase();
    if (du.includes('WL') || du.includes('WAITLIST') || su.includes('WL')) {
      const num =
        disp.match(/WL\D*(\d+)/i)?.[1] ??
        st.match(/WL\D*(\d+)/i)?.[1] ??
        disp.match(/(\d+)/)?.[1];
      return num ? `WL-${num}` : 'WL';
    }
    if (du.includes('RAC') || su.includes('RAC')) {
      return disp ? this.shortenDebugLabel(disp, 24) : 'RAC';
    }
    if (du.includes('REGRET') || su.includes('REGRET')) {
      return 'Regret';
    }
    if (disp) return this.shortenDebugLabel(disp, 24);
    if (ct) return this.shortenDebugLabel(ct, 24);
    if (st) return this.shortenDebugLabel(st, 24);
    return '?';
  }

  private shortenDebugLabel(s: string, max: number): string {
    const t = s.trim();
    if (t.length <= max) return t;
    return `${t.slice(0, Math.max(1, max - 1))}…`;
  }

  /** Build all confirmed class options sorted cheapest-first. */
  private buildConfirmedClassOptions(
    perClass: SegmentProbeRow[],
    classCodes: readonly string[],
  ): AlternatePathClassOption[] {
    const options: Array<AlternatePathClassOption & { fareN: number }> = [];
    for (let i = 0; i < perClass.length; i++) {
      const row = perClass[i];
      if (!row || !isLegConfirmed(row.day)) continue;
      const day = row.day;
      const fareN =
        typeof row.fare === 'number' && !Number.isNaN(row.fare)
          ? row.fare
          : Number.POSITIVE_INFINITY;
      options.push({
        travelClass: classCodes[i] ?? '',
        railDataStatus: day ? String(day.vendorPredictionStatus ?? '') : null,
        availablityStatus: day ? String(day.availablityStatus ?? '') : null,
        predictionPercentage: day
          ? String(day.predictionPercentage ?? '')
          : null,
        availabilityDisplayName: day
          ? String(day.availabilityDisplayName ?? '')
          : null,
        fare: row.fare,
        fareN,
      });
    }
    // Performance Optimization: Direct string comparison operator (< / >) is ~2x-5x faster than localeCompare in V8
    options.sort(
      (a, b) =>
        a.fareN - b.fareN ||
        (a.travelClass < b.travelClass
          ? -1
          : a.travelClass > b.travelClass
            ? 1
            : 0),
    );
    return options.map(({ fareN: _fareN, ...rest }) => rest);
  }

  private pickBestConfirmedClassIndex(
    perClass: SegmentProbeRow[],
  ): number | null {
    let best: { i: number; fare: number } | null = null;
    for (let i = 0; i < perClass.length; i++) {
      const row = perClass[i]?.day;
      if (!isLegConfirmed(row)) continue;
      const fare = perClass[i]?.fare;
      const fareN =
        typeof fare === 'number' && !Number.isNaN(fare)
          ? fare
          : Number.POSITIVE_INFINITY;
      if (
        best == null ||
        fareN < best.fare ||
        (fareN === best.fare && i < best.i)
      ) {
        best = { i, fare: fareN };
      }
    }
    return best?.i ?? null;
  }

  private async probeSegmentAllClasses(
    trainNo: string,
    fromStn: string,
    toStn: string,
    dateDdMmYyyy: string,
    classCodes: readonly string[],
    quota: string,
    segmentCache?: CacheService,
    signal?: AbortSignal,
    cachedSegments?: ReadonlyMap<string, SegmentProbeRow>,
    forceRefresh = false,
  ): Promise<MultiClassProbeResult> {
    signal?.throwIfAborted();
    // Bridge probes outside a hop wave still load all classes in one query.
    const hits = forceRefresh
      ? new Map<string, SegmentProbeRow>()
      : (cachedSegments ??
        (await (segmentCache ?? this.cache)
          .getMany<SegmentProbeRow>(
            classCodes.map((c) =>
              segmentAvailabilityCacheKey(
                trainNo,
                fromStn,
                toStn,
                dateDdMmYyyy,
                c,
                quota,
              ),
            ),
          )
          .catch(() => new Map<string, SegmentProbeRow>())));
    const perClass: SegmentProbeRow[] = classCodes.map(() => ({
      day: null,
      fare: null,
    }));
    await this.mapWithConcurrency(
      [...classCodes],
      ALT_PATH_PROBE_CONCURRENCY,
      async (c, i) => {
        signal?.throwIfAborted();
        perClass[i] = await this.fetchSegmentAvailability(
          trainNo,
          fromStn,
          toStn,
          dateDdMmYyyy,
          c,
          quota,
          segmentCache,
          signal,
          hits,
          false,
          forceRefresh,
        );
      },
    );

    const newlyFetched: Array<{
      key: string;
      value: SegmentProbeRow;
      ttlMs?: number;
    }> = [];
    for (let i = 0; i < classCodes.length; i++) {
      const c = classCodes[i];
      const row = perClass[i];
      const k = segmentAvailabilityCacheKey(
        trainNo,
        fromStn,
        toStn,
        dateDdMmYyyy,
        c,
        quota,
      );
      if ((forceRefresh || !hits.has(k)) && row && !row.fetchError) {
        newlyFetched.push({ key: k, value: row, ttlMs: AVL_SEGMENT_TTL_MS });
      }
    }

    const bestConfirmedClassIndex = this.pickBestConfirmedClassIndex(perClass);
    const displayRow = perClass.find((p) => p.day)?.day ?? null;
    return { perClass, bestConfirmedClassIndex, displayRow, newlyFetched };
  }

  private isProbeTrainDepartedOrCancelled(
    probe: MultiClassProbeResult,
  ): boolean {
    if (probe.bestConfirmedClassIndex != null) return false;
    const isDepartedOrCancelled = (day: AvlDayRow | null | undefined) => {
      if (!day) return false;
      const s = (day.availablityStatus ?? '').toUpperCase();
      const d = (day.availabilityDisplayName ?? '').toUpperCase();
      const v = (day.vendorPredictionStatus ?? '').toUpperCase();
      return (
        s === 'TRAIN DEPARTED' ||
        d === 'TRAIN DEPARTED' ||
        v === 'TRAIN DEPARTED' ||
        s === 'TRAIN CANCELLED' ||
        d === 'TRAIN CANCELLED' ||
        v === 'TRAIN CANCELLED'
      );
    };
    return (
      isDepartedOrCancelled(probe.displayRow) ||
      probe.perClass.some((p) => isDepartedOrCancelled(p.day))
    );
  }

  private async fetchSegmentAvailability(
    trainNo: string,
    fromStn: string,
    toStn: string,
    dateDdMmYyyy: string,
    travelClass: string,
    quota: string,
    segmentCache?: CacheService,
    signal?: AbortSignal,
    cachedSegments?: ReadonlyMap<string, SegmentProbeRow>,
    persist = true,
    forceRefresh = false,
  ): Promise<SegmentProbeRow> {
    signal?.throwIfAborted();
    if (this.isPastDate(dateDdMmYyyy)) {
      return {
        day: null,
        fare: null,
        fetchError: 'Journey date cannot be in the past',
      };
    }

    // The cron passes an in-memory cache so its probes never touch Postgres;
    // user requests fall through to the shared Postgres cache.
    const cache = segmentCache ?? this.cache;
    const cacheKey = segmentAvailabilityCacheKey(
      trainNo,
      fromStn,
      toStn,
      dateDdMmYyyy,
      travelClass,
      quota,
    );
    if (!forceRefresh) {
      const cached = cachedSegments
        ? cachedSegments.get(cacheKey)
        : await cache.get<SegmentProbeRow>(cacheKey).catch(() => null);
      signal?.throwIfAborted();
      if (cached) return cached;
    }

    try {
      return await this.segmentWork.run(
        cacheKey,
        async (sharedSignal) => {
          const raw = await this.checkAvailability(
            trainNo,
            fromStn,
            toStn,
            dateDdMmYyyy,
            travelClass,
            quota,
            sharedSignal,
          );
          sharedSignal.throwIfAborted();
          const result = {
            day: this.extractAvlDay(raw, dateDdMmYyyy),
            fare: this.extractFare(raw),
          };
          if (persist) {
            await cache
              .set(cacheKey, result, AVL_SEGMENT_TTL_MS)
              .catch(() => undefined);
          }
          return result;
        },
        signal,
        cache,
      );
    } catch (err) {
      signal?.throwIfAborted();
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `[booking-v2] availability segment failed ${trainNo} ${fromStn}-${toStn}: ${msg}`,
      );
      return { day: null, fare: null, fetchError: msg };
    }
  }

  private extractAvlDay(raw: unknown, dateDdMmYyyy: string): AvlDayRow | null {
    const row = extractAvlDayRow(raw, dateDdMmYyyy);
    return row ? this.normalizeAvlDayRow(row as Record<string, unknown>) : null;
  }

  private extractFare(raw: unknown): number | null {
    if (!raw || typeof raw !== 'object') return null;
    const data = (raw as Record<string, unknown>).data;
    if (!data || typeof data !== 'object') return null;
    const fi = (data as Record<string, unknown>).fareInfo;
    if (!fi || typeof fi !== 'object') return null;
    const tf = (fi as Record<string, unknown>).totalFare;
    if (typeof tf === 'number' && !Number.isNaN(tf)) return tf;
    if (typeof tf === 'string') {
      const n = parseFloat(tf);
      return Number.isNaN(n) ? null : n;
    }
    return null;
  }

  private async fetchPnrFromConfirmTkt(
    pnr: string,
  ): Promise<PnrStatusResponse> {
    const url = `https://cttrainsapi.confirmtkt.com/api/v2/ctpro/mweb/${encodeURIComponent(pnr)}?querysource=ct-web&locale=en&getHighChanceText=false&livePnr=false`;
    const response = await confirmTktPnrClient.post<{
      data?: {
        ctProResponse?: {
          isProUnlocked?: boolean;
          proTitle?: string;
          proBenefits?: Array<{
            title?: string;
            benefitItems?: Array<{
              type?: string;
              text?: string;
              unlockedText?: { text?: string; color?: string };
              featureType?: string;
            }>;
          }>;
        };
        pnrResponse?: {
          pnr?: string | null;
          trainNo?: string | null;
          trainName?: string | null;
          doj?: string | null;
          bookingDate?: string | null;
          quota?: string | null;
          from?: string | null;
          to?: string | null;
          reservationUpto?: string | null;
          boardingPoint?: string | null;
          class?: string | null;
          chartPrepared?: boolean | null;
          boardingStationName?: string | null;
          reservationUptoName?: string | null;
          sourceName?: string | null;
          destinationName?: string | null;
          departureTime?: string | null;
          arrivalTime?: string | null;
          duration?: string | null;
          passengerCount?: number | null;
          passengerStatus?: Array<{
            number?: number;
            bookingStatus?: string;
            currentStatus?: string;
            confirmTktStatus?: string;
            coach?: string;
            berth?: number | string;
            bookingBerthNo?: string | number;
            bookingCoachId?: string;
            currentBerthNo?: string | number;
            currentCoachId?: string;
            prediction?: string;
            predictionPercentage?: number | string;
            [key: string]: unknown;
          }> | null;
          error?: string | null;
          errorCode?: number | null;
          [key: string]: unknown;
        } | null;
      };
    }>(
      url,
      { proPlanName: 'CP1' },
      {
        headers: {
          Accept: '*/*',
          'Accept-Language': 'en-US,en;q=0.9',
          ApiKey: 'ct-web!2',
          ClientId: 'ct-web',
          'Content-Type': 'application/json',
          Origin: 'https://www.confirmtkt.com',
          Referer: 'https://www.confirmtkt.com/',
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36',
        },
        timeout: 12_000,
      },
    );

    const res = response.data;
    const pnrRes = res?.data?.pnrResponse;

    if (!pnrRes) {
      return {
        status: false,
        message: 'No data returned from PNR service',
      };
    }

    if (pnrRes.error || pnrRes.errorCode === 201 || !pnrRes.pnr) {
      return {
        status: false,
        message: pnrRes.error || 'Flushed PNR or PNR not yet generated',
      };
    }

    let formattedDoj = pnrRes.doj || '';
    if (formattedDoj) {
      const m = moment(formattedDoj, [
        'DD-MM-YYYY',
        'YYYY-MM-DD',
        'MMM D, YYYY',
      ]);
      if (m.isValid()) {
        formattedDoj = m.format('DD-MM-YYYY');
      }
    }

    const proPrediction = res?.data?.ctProResponse?.proBenefits
      ?.flatMap((b) => b.benefitItems ?? [])
      .find(
        (item) =>
          item.type === 'prediction' || item.featureType === 'racPrediction',
      );
    const predictionText = proPrediction?.unlockedText?.text;

    const passengerStatus = Array.isArray(pnrRes.passengerStatus)
      ? pnrRes.passengerStatus.map((p, idx) => ({
          Number: p.number ?? idx + 1,
          CurrentStatus: p.currentStatus || 'Unknown',
          BookingStatus: p.bookingStatus || '',
          ConfirmTktStatus:
            p.confirmTktStatus ||
            (p.currentStatus?.toUpperCase().includes('CNF')
              ? 'Confirm'
              : p.currentStatus || ''),
          Coach: p.coach || p.currentCoachId || '',
          Berth: p.berth || p.currentBerthNo || '',
          Prediction: p.prediction || predictionText || '',
          PredictionPercentage: p.predictionPercentage ?? undefined,
          ...p,
        }))
      : [];

    return {
      status: true,
      message: 'Success',
      data: {
        ...pnrRes,
        Pnr: pnrRes.pnr || pnr,
        TrainNo: pnrRes.trainNo || '',
        TrainName: pnrRes.trainName || '',
        Doj: formattedDoj,
        Quota: pnrRes.quota || '',
        Class: pnrRes.class || '',
        From: pnrRes.from || pnrRes.boardingPoint || '',
        To: pnrRes.to || pnrRes.reservationUpto || '',
        BoardingStationName: pnrRes.boardingStationName || '',
        SourceName: pnrRes.sourceName || '',
        DestinationName: pnrRes.destinationName || '',
        ReservationUptoName: pnrRes.reservationUptoName || '',
        DepartureTime: pnrRes.departureTime || '',
        ArrivalTime: pnrRes.arrivalTime || '',
        Duration: pnrRes.duration || '',
        ChartPrepared: Boolean(pnrRes.chartPrepared),
        ChartStatus: pnrRes.chartPrepared
          ? 'Chart Prepared'
          : 'Chart Not Prepared',
        PassengerStatus: passengerStatus,
      },
    };
  }

  private async fetchPnrFromRapidApi(pnr: string): Promise<PnrStatusResponse> {
    const key =
      process.env.RAPIDAPI_IRCTC_KEY ??
      process.env.IRCTC_RAPIDAPI_KEY ??
      process.env.RAPIDAPI_KEY;

    if (!key) {
      throw new Error('RapidAPI key for IRCTC PNR status is not configured');
    }

    const response = await rapidApiPnrClient.get<{
      success?: boolean;
      status?: boolean;
      message?: string;
      data?: {
        pnrNumber?: string;
        dateOfJourney?: string;
        trainNumber?: string;
        trainName?: string;
        sourceStation?: string;
        destinationStation?: string;
        reservationUpto?: string;
        boardingPoint?: string;
        journeyClass?: string;
        numberOfpassenger?: number;
        chartStatus?: string;
        quota?: string;
        arrivalDate?: string;
        passengerList?: Array<{
          passengerSerialNumber?: number;
          bookingStatus?: string;
          bookingCoachId?: string;
          bookingBerthNo?: number | string;
          bookingBerthCode?: string;
          bookingStatusDetails?: string;
          currentStatus?: string;
          currentCoachId?: string;
          currentBerthNo?: number | string;
          currentBerthCode?: string;
          currentStatusDetails?: string;
          [key: string]: unknown;
        }>;
        [key: string]: unknown;
      };
      [key: string]: unknown;
    }>(
      `https://irctc-indian-railway-pnr-status.p.rapidapi.com/getPNRStatus/${encodeURIComponent(pnr)}`,
      {
        headers: {
          'x-rapidapi-key': key,
          'x-rapidapi-host': 'irctc-indian-railway-pnr-status.p.rapidapi.com',
          'Content-Type': 'application/json',
        },
        timeout: 10_000,
      },
    );

    const res = response.data;
    if (!res || res.success === false || res.status === false) {
      return {
        status: false,
        message: res?.message || 'PNR not found or flushed',
      };
    }

    if (!res.data) {
      return {
        status: false,
        message: res.message || 'No data found for this PNR',
      };
    }

    const d = res.data;
    let formattedDoj = '';
    let departureTime = '';
    if (d.dateOfJourney) {
      const m = moment(d.dateOfJourney, [
        'MMM D, YYYY h:mm:ss A',
        'MMM DD, YYYY h:mm:ss A',
        'DD-MM-YYYY',
        'YYYY-MM-DD',
      ]);
      if (m.isValid()) {
        formattedDoj = m.format('DD-MM-YYYY');
        departureTime = m.format('HH:mm');
      } else {
        formattedDoj = d.dateOfJourney;
      }
    }

    let arrivalTime = '';
    if (d.arrivalDate) {
      const arrM = moment(d.arrivalDate, [
        'MMM D, YYYY h:mm:ss A',
        'MMM DD, YYYY h:mm:ss A',
        'DD-MM-YYYY',
        'YYYY-MM-DD',
      ]);
      if (arrM.isValid()) {
        arrivalTime = arrM.format('HH:mm');
      }
    }

    const passengerStatus = Array.isArray(d.passengerList)
      ? d.passengerList.map((p, idx) => ({
          Number: p.passengerSerialNumber ?? idx + 1,
          CurrentStatus: p.currentStatusDetails || p.currentStatus || 'Unknown',
          BookingStatus: p.bookingStatusDetails || p.bookingStatus || '',
          ConfirmTktStatus:
            p.currentStatus === 'CNF' ? 'Confirm' : p.currentStatus || '',
          ...p,
        }))
      : [];

    return {
      status: true,
      message: res.message || 'Success',
      data: {
        ...d,
        Pnr: d.pnrNumber || pnr,
        TrainNo: d.trainNumber || '',
        TrainName: d.trainName || '',
        Doj: formattedDoj,
        Quota: d.quota || '',
        Class: d.journeyClass || '',
        From: d.sourceStation || d.boardingPoint || '',
        To: d.destinationStation || d.reservationUpto || '',
        BoardingStationName: d.boardingPoint || '',
        SourceName: d.sourceStation || '',
        DestinationName: d.destinationStation || '',
        ReservationUptoName: d.reservationUpto || '',
        DepartureTime: departureTime,
        ArrivalTime: arrivalTime,
        ChartPrepared: d.chartStatus === 'Chart Prepared',
        ChartStatus: d.chartStatus || '',
        PassengerStatus: passengerStatus,
      },
    };
  }

  async getPnrStatus(pnr: string): Promise<PnrStatusResponse> {
    this.logger.log(`[pnr] Fetching PNR status for ${pnr}`);

    // 1. Primary provider: ConfirmTkt API
    try {
      return await this.fetchPnrFromConfirmTkt(pnr);
    } catch (ctErr: unknown) {
      const ctMsg = ctErr instanceof Error ? ctErr.message : String(ctErr);
      this.logger.warn(
        `[pnr] ConfirmTkt API failed for ${pnr} (${ctMsg}), attempting fallback...`,
      );
    }

    // 2. Fallback provider: RapidAPI
    try {
      return await this.fetchPnrFromRapidApi(pnr);
    } catch (rapidErr: unknown) {
      const rapidMsg =
        rapidErr instanceof Error ? rapidErr.message : String(rapidErr);
      this.logger.error(
        `[pnr] All PNR providers failed for ${pnr}: ${rapidMsg}`,
      );
      throw new Error(`Failed to fetch PNR status: ${rapidMsg}`);
    }
  }
}
