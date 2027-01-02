"use client";

import {
  Fragment,
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { hasAnyAvailableSeat } from "@/lib/bookingV2Availability";
import { JourneyDatePicker } from "@/components/booking-v2/JourneyDatePicker";
import dynamic from "next/dynamic";
import { shareDomElementAsPng } from "@/lib/shareDomScreenshot";
import { cn } from "@/lib/utils";
import { useAlternatePaths } from "@/components/booking-v2/useAlternatePaths";
import { useSearchCredits } from "@/components/search-credits/useSearchCredits";
import { SearchCreditsPaywall } from "@/components/search-credits/SearchCreditsPaywall";
import { useSearchCreditsFeatureFlag } from "@/lib/hooks/useSearchCreditsFeatureFlag";
import { useLockBodyScroll } from "@/lib/hooks/useLockBodyScroll";
import {
  ExhaustedError,
  authHeaders,
  consumePendingCreditResume,
  creditsFetchCredentials,
  fetchCreditBalance,
  newSearchRequestId,
  notifySearchCreditsUpdated,
  peekPendingCreditResume,
  throwIfExhaustedResponse,
} from "@/lib/search-credits";
import { TrainSearchV2ProgressBar } from "@/components/home/TrainSearchV2ProgressBar";
import { TrainSearchV2Card } from "@/components/home/TrainSearchV2Card";
import { ConnectingTrainCard } from "@/components/booking-v2/ConnectingTrainCard";
import {
  fetchConnectingTrains,
  type ConnectingJourneyDto,
} from "@/lib/connectingTrains";
import { TrainSearchSkeleton } from "@/components/home/TrainSearchSkeleton";
import { FlightCallbackDialog } from "@/components/flights/FlightCallbackDialog";
import { FlightCheapestBanner } from "@/components/flights/FlightCheapestBanner";
import {
  fetchCheapestFlight,
  flightBannerInsertIndex,
  type CheapestFlightOffer,
} from "@/lib/flights";
import {
  sortTrainSearchV2,
  extractScanMetaFromResult,
  type TrainScanMeta,
} from "@/lib/trainSearchV2Sort";
import { normalizeClassCodes } from "@/lib/trainClasses";
import { getJourneyDateError } from "@/lib/advanceReservation";
import { isAdminUser as checkIsAdminUser } from "@/lib/admin";
import { HomeBannerAd } from "@/components/home/HomeSideAd";
import {
  MakeMyTripMobileAdvert,
  MakeMyTripSideAdvert,
} from "@/components/ads/SideAdvert";
import { useAutoAnimate } from "@formkit/auto-animate/react";

const SearchPnrPanel = dynamic(
  () =>
    import("@/components/booking-v2/SearchPnrPanel").then(
      (m) => m.SearchPnrPanel,
    ),
  {
    loading: () => (
      <div className="shadow-xs flex h-36 items-center justify-center rounded-xl border border-gray-200 bg-white p-6">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
      </div>
    ),
  },
);

const AlternatePathContent = dynamic(() =>
  import("@/components/booking-v2/AlternatePathContent").then(
    (m) => m.AlternatePathContent,
  ),
);

const TrainScheduleBottomSheet = dynamic(() =>
  import("@/components/booking-v2/TrainScheduleBottomSheet").then(
    (m) => m.TrainScheduleBottomSheet,
  ),
);
import type {
  AlternatePathsResponse,
  TrainListItem,
} from "@/components/booking-v2/alternatePathsTypes";

import { Header } from "@/components/Header";
import { HomeSeoContent } from "@/components/HomeSeoContent";
import { HomeFeaturedGuides } from "@/components/home/HomeFeaturedGuides";
import type { FeaturedGuide } from "@/lib/adsense-featured-guides";
import { fillTemplate } from "@/lib/home/fill-template";
import type { HomeChromeCopy } from "@/lib/home/home-landing-types";
import {
  StationFieldSimple,
  todayYmd,
} from "@/components/home/StationFieldSimple";
import {
  MobileModifySearchSheet,
  formatShortDate,
} from "@/components/home/MobileModifySearchSheet";
import { TrainClassMultiSelect } from "@/components/home/TrainClassMultiSelect";
import { HowSplitBookingWorks } from "@/components/home/HowSplitBookingWorks";
import { HowPnrAlternateWorks } from "@/components/home/HowPnrAlternateWorks";
import { HomePnrSeoContent } from "@/components/home/HomePnrSeoContent";
import { HomeTrustStrip } from "@/components/home/HomeTrustStrip";
import ChartTimesFinder from "@/app/chart-times/ChartTimesFinder";
import type { HomeStrings } from "@/lib/home/home-langs";

import {
  type StationRow,
  fetchStationSuggestions,
  getCachedStationSuggestions,
} from "@/lib/stationCacheClient";

type BestTrainScore = {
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

type BestTrainCandidateResult = {
  train: TrainListItem;
  alternatePath: AlternatePathsResponse;
  score: BestTrainScore;
  rankReason: string;
};

type BestTrainSearchResult = {
  from: string;
  to: string;
  date: string;
  acOnly: boolean;
  totalTrainsFound: number;
  candidatesEvaluated: number;
  candidatesSkipped: number;
  results: BestTrainCandidateResult[];
};

type BestTrainProgressEvent =
  | { type: "search_start"; from: string; to: string; date: string }
  | {
      type: "candidates_ready";
      totalTrainsFound: number;
      candidateCount: number;
    }
  | {
      type: "train_started";
      trainNumber: string;
      trainName: string | null;
      index: number;
      total: number;
    }
  | {
      type: "train_done";
      trainNumber: string;
      trainName: string | null;
      index: number;
      total: number;
      result: BestTrainCandidateResult | null;
      skippedReason?: string;
    }
  | { type: "done"; resultCount: number; evaluatedCount: number };

/** One confirmed/realtime leg of a cached best-train path (trimmed subset). */
type CachedBestTrainLeg = {
  from: string;
  to: string;
  segmentKind: "confirmed" | "check_realtime";
  travelClass: string | null;
  fare: number | null;
  departureTime: string | null;
  arrivalTime: string | null;
  durationMinutes?: number | null;
};

/** Trimmed best-train payload served by GET /best-trains/cached. */
type CachedBestTrain = {
  train: {
    trainNumber: string;
    trainName: string | null;
    departureTime: string | null;
    arrivalTime: string | null;
  };
  legs: CachedBestTrainLeg[];
  /** Station code -> display name for the codes used in `legs` (may be absent on older cache rows). */
  stationNames?: Record<string, string>;
  totalFare: number | null;
  isComplete: boolean;
  rankReason: string;
};

type CachedBestTrainResponse =
  { cached: true; cachedAt: string; best: CachedBestTrain } | { cached: false };

/**
 * Cap the best-train scan at the first N listed trains. Each candidate fans out
 * an expensive per-segment availability scan, so we only send the top few to the
 * backend rather than the entire (often 30–60 train) search result.
 */
const BEST_TRAIN_SCAN_LIMIT = 10;

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function journeyDateMessages(chrome: HomeChromeCopy) {
  return {
    invalid: chrome.dateInvalid,
    past: chrome.datePast,
    future: chrome.dateFuture,
  };
}

function extractAxiosMessage(e: unknown, chrome: HomeChromeCopy): string {
  if (e && typeof e === "object") {
    const ax = e as {
      isAxiosError?: boolean;
      response?: { status?: number; data?: { message?: string | string[] } };
      code?: string;
      message?: string;
    };
    // Connection-level failure: no HTTP response ever arrived (axios doesn't
    // even set `response` then), and lib/api.ts already retried. That's the
    // device failing to reach the server — almost always the user's own
    // connection — so say that instead of axios's alarming bare "Network Error".
    if (ax.isAxiosError && !ax.response) {
      if (ax.code === "ECONNABORTED" || ax.code === "ETIMEDOUT") {
        return chrome.timeout;
      }
      return chrome.offline;
    }
    const d = ax.response?.data?.message;
    if (Array.isArray(d)) return d.join(", ");
    if (typeof d === "string" && d.trim()) return d;
    if (ax.response?.status === 502 || ax.response?.status === 503) {
      return chrome.stationUnavailable;
    }
    if (ax.response?.status === 400) return chrome.typeMoreStations;
  }
  if (e instanceof Error && e.message) return e.message;
  return chrome.stationsLoadFailed;
}

function UrlSearchParamsSync({
  onParams,
}: {
  onParams: (
    fromCode: string | null,
    toCode: string | null,
    fromName: string | null,
    toName: string | null,
    dateParam: string | null,
    classesParam: string | null,
    tabParam: string | null,
    pnrParam: string | null,
  ) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    onParams(
      searchParams.get("from"),
      searchParams.get("to"),
      searchParams.get("fromName"),
      searchParams.get("toName"),
      searchParams.get("date"),
      searchParams.get("classes"),
      searchParams.get("tab"),
      searchParams.get("pnr"),
    );
  }, [searchParams, onParams]);
  return null;
}

function BookingV2PageContent({
  lang,
  t,
  featuredGuides = [],
  autoSearch = false,
}: {
  lang: string;
  t: HomeStrings;
  featuredGuides?: FeaturedGuide[];
  autoSearch?: boolean;
}) {
  const landing = t.landing;
  const chrome = landing.chrome;
  const classLabels = {
    allShort: chrome.allShort,
    allClasses: chrome.allClasses,
    classAria: chrome.classAria,
    classListAria: chrome.classListAria,
    names: chrome.classNames,
  };
  const router = useRouter();
  const pathname = usePathname();
  const [fromQ, setFromQ] = useState("");
  const [toQ, setToQ] = useState("");
  const fromDeb = useDebounced(fromQ, 300);
  const toDeb = useDebounced(toQ, 300);
  const [fromSt, setFromSt] = useState<StationRow | null>(null);
  const [toSt, setToSt] = useState<StationRow | null>(null);
  const [fromOpen, setFromOpen] = useState(false);
  const [toOpen, setToOpen] = useState(false);
  const [fromSuggest, setFromSuggest] = useState<StationRow[]>([]);
  const [toSuggest, setToSuggest] = useState<StationRow[]>([]);
  const [fromSuggestError, setFromSuggestError] = useState<string | null>(null);
  const [toSuggestError, setToSuggestError] = useState<string | null>(null);
  const [fromLoad, setFromLoad] = useState(false);
  const [toLoad, setToLoad] = useState(false);

  // Only one station dropdown open at a time. Several field instances can
  // share this state (e.g. hidden compact bar + mobile sheet), so opening or
  // closing one always settles the other — previously the other closed
  // implicitly via outside-click, which unmounts the tapped list mid-tap.
  const openFrom = useCallback((open: boolean) => {
    setFromOpen(open);
    setToOpen(false);
  }, []);

  const openTo = useCallback((open: boolean) => {
    setToOpen(open);
    setFromOpen(false);
  }, []);

  const handleFromUserType = useCallback((q: string) => {
    setFromQ(q);
    startTransition(() => {
      setFromSt(null);
    });
  }, []);

  const handleToUserType = useCallback((q: string) => {
    setToQ(q);
    startTransition(() => {
      setToSt(null);
    });
  }, []);
  const [journeyDate, setJourneyDate] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [stopFilters, setStopFilters] = useState({
    direct: true,
    oneStop: true,
  });
  // Inputs are drafts; results and scans only consume the last submission.
  const [submittedSearch, setSubmittedSearch] = useState<{
    from: StationRow;
    to: StationRow;
    date: string;
    classes: string[];
  } | null>(null);
  const resultClasses = submittedSearch?.classes;
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [flightOffer, setFlightOffer] = useState<CheapestFlightOffer | null>(
    null,
  );
  const [flightDialogOpen, setFlightDialogOpen] = useState(false);
  const flightSearchSeq = useRef(0);
  const [flightBannerRandom, setFlightBannerRandom] = useState(0.5);

  const handleJourneyDateChange = useCallback(
    (ymd: string) => {
      const error = getJourneyDateError(
        ymd,
        new Date(),
        journeyDateMessages(chrome),
      );
      if (error) {
        setSearchError(error);
        return;
      }
      setJourneyDate(ymd);
      setSearchError(null);
      trackAnalyticsEvent({
        name: "search_date_selected",
        properties: { journey_date: ymd },
      });
    },
    [chrome],
  );

  const swapStations = useCallback(() => {
    setFromSt(toSt);
    setToSt(fromSt);
    setFromQ(toQ);
    setToQ(fromQ);
  }, [fromSt, toSt, fromQ, toQ]);

  const [searchType, setSearchType] = useState<"route" | "pnr" | "seat">(
    "route",
  );
  const [initialPnrParam, setInitialPnrParam] = useState<string | undefined>();

  const handleUrlParams = useCallback(
    (
      fromCode: string | null,
      toCode: string | null,
      fromName: string | null,
      toName: string | null,
      dateParam: string | null,
      classesParam: string | null,
      tabParam: string | null,
      pnrParam: string | null,
    ) => {
      if (fromCode && toCode) {
        const fSt = {
          stationCode: fromCode.toUpperCase(),
          stationName: fromName || fromCode.toUpperCase(),
        };
        const tSt = {
          stationCode: toCode.toUpperCase(),
          stationName: toName || toCode.toUpperCase(),
        };
        setFromSt(fSt);
        setFromQ(
          fromName
            ? `${fromCode.toUpperCase()} - ${fromName}`
            : fromCode.toUpperCase(),
        );
        setToSt(tSt);
        setToQ(
          toName ? `${toCode.toUpperCase()} - ${toName}` : toCode.toUpperCase(),
        );
      }
      if (dateParam) {
        setJourneyDate(dateParam);
      }
      setSelectedClasses(normalizeClassCodes(classesParam?.split(",")));
      if (tabParam === "pnr" || pnrParam) {
        setSearchType("pnr");
        if (pnrParam) setInitialPnrParam(pnrParam);
      } else if (tabParam === "seat") {
        setSearchType("seat");
      }
    },
    [],
  );
  const acOnly = false;
  useEffect(() => {
    setJourneyDate((date) => date ?? todayYmd());
  }, []);
  const [trains, setTrains] = useState<TrainListItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [expandSearch, setExpandSearch] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [bestTrainLoading, setBestTrainLoading] = useState(false);
  const [bestTrainError, setBestTrainError] = useState<string | null>(null);
  const [bestTrainResult, setBestTrainResult] =
    useState<BestTrainSearchResult | null>(null);
  const [bestTrainProgress, setBestTrainProgress] = useState<
    BestTrainProgressEvent[]
  >([]);
  const bestTrainRequestRef = useRef<AbortController | null>(null);
  useEffect(() => () => bestTrainRequestRef.current?.abort(), []);
  // Precomputed best seat served instantly from the route cache (popular routes).
  const [cachedBest, setCachedBest] = useState<{
    best: CachedBestTrain;
    cachedAt: string;
  } | null>(null);
  const altAlternatePathCaptureRef = useRef<HTMLDivElement>(null);
  const [altShareBusy, setAltShareBusy] = useState(false);

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTrainNumber, setScheduleTrainNumber] = useState("");
  const [scheduleHighlightFrom, setScheduleHighlightFrom] = useState("");
  const [scheduleHighlightTo, setScheduleHighlightTo] = useState("");

  // Shared alternate-paths engine for the Route tab. The IRCTC nightly
  // maintenance gate is intentionally NOT applied here: route search and
  // alternate paths run on ConfirmTkt + RapidAPI, which stay up during the
  // IRCTC online-charts maintenance window. The gate lives in SeatStatus
  // (Chart Vacancy + Live Seat Tracker), which do hit the online-charts API.
  const alt = useAlternatePaths({ acOnly, selectedClasses: resultClasses });
  const creditsPaywall = useSearchCredits();
  const paywallEnabled = useSearchCreditsFeatureFlag();
  const [resumeCardAction, setResumeCardAction] = useState<{
    trainNumber: string;
    kind: "train_scan" | "cached_preview";
    seq: number;
  } | null>(null);
  const didResumeAutoSearchRef = useRef(false);
  const didResumeActionRef = useRef(false);

  // Open the credit paywall when a ticket scan is rejected (HTTP 402).
  const { openPaywall: openCreditsPaywall } = creditsPaywall;
  useEffect(() => {
    if (alt.needsPayment) {
      openCreditsPaywall(alt.needsPayment, { source: "alternate_paths" });
    }
  }, [alt.needsPayment, openCreditsPaywall]);
  const {
    altForTrain,
    altTrainName,
    altAvlClasses,
    altLoading,
    altResult,
    altError,
    altProgress,
    setAltResult,
    setAltForTrain,
    setAltTrainName,
    reset: resetAlternates,
  } = alt;
  useLockBodyScroll(
    searchType === "route" &&
      Boolean(altResult || altError || (altLoading && altForTrain)),
  );

  const [v2DiscoveredEndToEndTrains, setV2DiscoveredEndToEndTrains] = useState<
    Set<string>
  >(new Set());

  const [v2DiscoveredPartialTrains, setV2DiscoveredPartialTrains] = useState<
    Set<string>
  >(new Set());
  const [v2CompletedScans, setV2CompletedScans] = useState<Set<string>>(
    new Set(),
  );
  const [v2InFlightScans, setV2InFlightScans] = useState<Set<string>>(
    new Set(),
  );
  const [showCancelScanConfirm, setShowCancelScanConfirm] = useState(false);
  const [v2ScanMetaMap, setV2ScanMetaMap] = useState<
    Map<string, TrainScanMeta>
  >(new Map());

  const [connectingJourneys, setConnectingJourneys] = useState<
    ConnectingJourneyDto[]
  >([]);
  const [connectingLoading, setConnectingLoading] = useState(false);
  const [connectingCorridorSupported, setConnectingCorridorSupported] =
    useState(false);

  // Keep search result card's cached alternate path and sorting in sync when refreshed
  useEffect(() => {
    if (!altResult || !altForTrain || altForTrain.includes("/")) return;
    setTrains((prev) =>
      prev.map((t) =>
        t.trainNumber === altForTrain
          ? { ...t, cachedAlternatePath: altResult }
          : t,
      ),
    );
    if (altResult.legs && altResult.legs.length > 0) {
      const meta = extractScanMetaFromResult(altResult);
      setV2ScanMetaMap((prev) => new Map(prev).set(altForTrain, meta));
      if (meta.isComplete) {
        setV2DiscoveredEndToEndTrains((prev) => new Set(prev).add(altForTrain));
        setV2DiscoveredPartialTrains((prev) => {
          const next = new Set(prev);
          next.delete(altForTrain);
          return next;
        });
      } else {
        setV2DiscoveredPartialTrains((prev) => new Set(prev).add(altForTrain));
        setV2DiscoveredEndToEndTrains((prev) => {
          const next = new Set(prev);
          next.delete(altForTrain);
          return next;
        });
      }
    }
  }, [altResult, altForTrain]);
  const v2TrackedViewKeyRef = useRef<string>("");
  const v2TrackedAutoScanKeyRef = useRef<string>("");

  // Smooth layout FLIP animation for train search cards when dynamically re-sorted
  const [v2TrainListAnimateRef] = useAutoAnimate<HTMLUListElement>({
    duration: 400,
    easing: "cubic-bezier(0.25, 1, 0.5, 1)",
  });

  // Prioritized multi-tier sorting:
  // 1. Direct IRCTC availability (chronological)
  // 2. End-to-end full split journeys (chronological)
  // 3. Partial split journeys (longest confirmed duration/hours first, then chronological)
  // 4. Waitlisted only / in-flight scan (chronological)
  const displayTrains = useMemo(() => {
    return sortTrainSearchV2(trains, {
      acOnly,
      selectedClasses: resultClasses,
      scanMetaMap: v2ScanMetaMap,
      endToEndTrains: v2DiscoveredEndToEndTrains,
      partialTrains: v2DiscoveredPartialTrains,
    });
  }, [
    trains,
    acOnly,
    resultClasses,
    v2ScanMetaMap,
    v2DiscoveredEndToEndTrains,
    v2DiscoveredPartialTrains,
  ]);
  const flightBannerIndex = flightBannerInsertIndex(
    displayTrains.length,
    () => flightBannerRandom,
  );
  const flightBannerInList =
    Boolean(flightOffer) && !searchLoading && displayTrains.length > 0;
  const flightBanner = flightOffer ? (
    <FlightCheapestBanner
      offer={flightOffer}
      copy={landing.flights}
      onClick={() => setFlightDialogOpen(true)}
    />
  ) : null;

  const v2AutoScanTrainNumbers = useMemo(() => {
    // Only trains with cached alternate paths show tickets automatically;
    // uncached trains remain on the "Search Tickets" button without auto-scanning.
    return new Set<string>();
  }, []);

  const v2Stats = useMemo(() => {
    let directAvailableCount = 0;
    let waitlistedCount = 0;
    for (const t of trains) {
      if (hasAnyAvailableSeat(t, { acOnly, selectedClasses: resultClasses })) {
        directAvailableCount++;
      } else {
        waitlistedCount++;
      }
    }
    return {
      directAvailableCount,
      waitlistedCount,
      totalToScan: v2AutoScanTrainNumbers.size,
    };
  }, [trains, acOnly, resultClasses, v2AutoScanTrainNumbers.size]);

  const v2TotalDiscoveredCount = useMemo(() => {
    return new Set([
      ...v2DiscoveredEndToEndTrains,
      ...v2DiscoveredPartialTrains,
    ]).size;
  }, [v2DiscoveredEndToEndTrains, v2DiscoveredPartialTrains]);

  const handleV2SeatsDiscovered = useCallback(
    (
      trainNumber: string,
      isComplete?: boolean,
      confirmedDurationMinutes?: number,
    ) => {
      setV2ScanMetaMap((prev) => {
        const next = new Map(prev);
        const prevMeta = next.get(trainNumber);
        next.set(trainNumber, {
          isComplete: Boolean(isComplete || prevMeta?.isComplete),
          confirmedDurationMinutes: Math.max(
            prevMeta?.confirmedDurationMinutes ?? 0,
            confirmedDurationMinutes ?? 0,
          ),
        });
        return next;
      });

      if (isComplete) {
        setV2DiscoveredEndToEndTrains((prev) =>
          prev.has(trainNumber) ? prev : new Set(prev).add(trainNumber),
        );
        setV2DiscoveredPartialTrains((prev) => {
          if (!prev.has(trainNumber)) return prev;
          const next = new Set(prev);
          next.delete(trainNumber);
          return next;
        });
      } else {
        setV2DiscoveredPartialTrains((prev) =>
          prev.has(trainNumber) ? prev : new Set(prev).add(trainNumber),
        );
      }
    },
    [],
  );

  const handleV2ScanStart = useCallback((trainNumber: string) => {
    setV2InFlightScans((prev) =>
      prev.has(trainNumber) ? prev : new Set(prev).add(trainNumber),
    );
  }, []);

  const handleV2ScanComplete = useCallback(
    (
      trainNumber: string,
      hasTickets: boolean,
      isComplete?: boolean,
      confirmedDurationMinutes?: number,
    ) => {
      setV2InFlightScans((prev) => {
        if (!prev.has(trainNumber)) return prev;
        const next = new Set(prev);
        next.delete(trainNumber);
        return next;
      });
      setV2CompletedScans((prev) => new Set(prev).add(trainNumber));
      if (hasTickets) {
        setV2ScanMetaMap((prev) => {
          const next = new Map(prev);
          const prevMeta = next.get(trainNumber);
          next.set(trainNumber, {
            isComplete: Boolean(isComplete || prevMeta?.isComplete),
            confirmedDurationMinutes: Math.max(
              prevMeta?.confirmedDurationMinutes ?? 0,
              confirmedDurationMinutes ?? 0,
            ),
          });
          return next;
        });

        if (isComplete) {
          setV2DiscoveredEndToEndTrains((prev) =>
            new Set(prev).add(trainNumber),
          );
          setV2DiscoveredPartialTrains((prev) => {
            if (!prev.has(trainNumber)) return prev;
            const next = new Set(prev);
            next.delete(trainNumber);
            return next;
          });
        } else {
          setV2DiscoveredPartialTrains((prev) =>
            new Set(prev).add(trainNumber),
          );
        }
      }
    },
    [],
  );

  const v2IsLoading = useMemo(() => {
    if (v2Stats.totalToScan === 0) return false;
    return v2CompletedScans.size < v2Stats.totalToScan;
  }, [v2CompletedScans.size, v2Stats.totalToScan]);

  useEffect(() => {
    if (trains.length > 0 && submittedSearch) {
      const { from, to, date, classes } = submittedSearch;
      const classesKey = classes.slice().sort().join(",");
      const searchKey = `${from.stationCode}-${to.stationCode}-${date}-${acOnly}-${classesKey}`;
      if (v2TrackedViewKeyRef.current !== searchKey) {
        v2TrackedViewKeyRef.current = searchKey;
        trackAnalyticsEvent({
          name: "train_search_v2_viewed",
          properties: {
            from_code: from.stationCode,
            to_code: to.stationCode,
            journey_date: date,
            total_trains: trains.length,
            direct_available_count: v2Stats.directAvailableCount,
            waitlisted_count: v2Stats.waitlistedCount,
          },
        });
      }

      if (
        v2AutoScanTrainNumbers.size > 0 &&
        v2TrackedAutoScanKeyRef.current !== searchKey
      ) {
        v2TrackedAutoScanKeyRef.current = searchKey;
        trackAnalyticsEvent({
          name: "train_search_v2_auto_scan_started",
          properties: {
            train_numbers: Array.from(v2AutoScanTrainNumbers),
            from_code: from.stationCode,
            to_code: to.stationCode,
            journey_date: date,
            total_trains: v2AutoScanTrainNumbers.size,
          },
        });
      }
    }
  }, [trains.length, submittedSearch, acOnly, v2Stats, v2AutoScanTrainNumbers]);

  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    try {
      setIsAdminUser(checkIsAdminUser());

      // Auto-render injected data for headless screenshots
      const botRenderStr = window.localStorage.getItem("bot_render_alt");
      if (botRenderStr) {
        const payload = JSON.parse(botRenderStr);
        setAltResult(payload.altResult);
        setAltForTrain(payload.trainNumber);
        setAltTrainName(payload.trainName);
        if (payload.journeyDate) {
          setJourneyDate(payload.journeyDate);
        }
        if (payload.trains) {
          setTrains(payload.trains);
        }
        window.localStorage.removeItem("bot_render_alt");
      }
    } catch {
      /* ignore */
    }
  }, []);

  const shareAlternatePathScreenshot = useCallback(async () => {
    const el = altAlternatePathCaptureRef.current;
    if (!el) return;
    setAltShareBusy(true);
    try {
      const trainLabel = altTrainName?.trim() || altForTrain || "train";
      const result = await shareDomElementAsPng(el, {
        fileName: "lastberth-journey.png",
        title: `LastBerth — ${trainLabel}`,
        text: `Journey options: ${trainLabel}`,
      });
      if (!result.ok) {
        if (result.code === "share_rejected") return;
        window.alert(result.message ?? chrome.shareFailed);
        return;
      }
      if (result.via === "download") {
        window.alert(chrome.shareSaved);
      }
    } finally {
      setAltShareBusy(false);
    }
  }, [altForTrain, altTrainName, chrome]);

  useEffect(() => {
    if (fromDeb.length < 2) {
      setFromSuggest([]);
      setFromSuggestError(null);
      return;
    }
    const cached = getCachedStationSuggestions(fromDeb);
    if (cached) {
      setFromSuggest(cached);
      setFromSuggestError(null);
      setFromLoad(false);
      return;
    }
    let c = false;
    setFromLoad(true);
    setFromSuggestError(null);
    fetchStationSuggestions(fromDeb)
      .then((list) => {
        if (!c) {
          setFromSuggest(list);
          setFromSuggestError(null);
        }
      })
      .catch((e) => {
        if (!c) {
          const errMsg = extractAxiosMessage(e, chrome);
          setFromSuggest([]);
          setFromSuggestError(errMsg);
          trackAnalyticsEvent({
            name: "station_suggestion_failed",
            properties: { error: errMsg, query: fromDeb, field: "from" },
          });
        }
      })
      .finally(() => {
        if (!c) setFromLoad(false);
      });
    return () => {
      c = true;
    };
  }, [fromDeb, chrome]);

  useEffect(() => {
    if (toDeb.length < 2) {
      setToSuggest([]);
      setToSuggestError(null);
      return;
    }
    const cached = getCachedStationSuggestions(toDeb);
    if (cached) {
      setToSuggest(cached);
      setToSuggestError(null);
      setToLoad(false);
      return;
    }
    let c = false;
    setToLoad(true);
    setToSuggestError(null);
    fetchStationSuggestions(toDeb)
      .then((list) => {
        if (!c) {
          setToSuggest(list);
          setToSuggestError(null);
        }
      })
      .catch((e) => {
        if (!c) {
          const errMsg = extractAxiosMessage(e, chrome);
          setToSuggest([]);
          setToSuggestError(errMsg);
          trackAnalyticsEvent({
            name: "station_suggestion_failed",
            properties: { error: errMsg, query: toDeb, field: "to" },
          });
        }
      })
      .finally(() => {
        if (!c) setToLoad(false);
      });
    return () => {
      c = true;
    };
  }, [toDeb, chrome]);

  const executeSearch = useCallback(async () => {
    if (!fromSt || !toSt) {
      setSearchError(chrome.selectStations);
      return;
    }
    if (!journeyDate) {
      setSearchError(chrome.pickDate);
      return;
    }
    const dateError = getJourneyDateError(
      journeyDate,
      new Date(),
      journeyDateMessages(chrome),
    );
    if (dateError) {
      setSearchError(dateError);
      return;
    }
    setSubmittedSearch({
      from: fromSt,
      to: toSt,
      date: journeyDate,
      classes: [...selectedClasses],
    });
    const flightSeq = ++flightSearchSeq.current;
    setFlightBannerRandom(Math.random());
    setFlightOffer(null);
    setFlightDialogOpen(false);
    void fetchCheapestFlight(
      fromSt.stationCode,
      toSt.stationCode,
      journeyDate,
    ).then((offer) => {
      if (flightSearchSeq.current === flightSeq) setFlightOffer(offer);
    });
    trackAnalyticsEvent({
      name: "search_tickets_clicked",
      properties: {
        from_code: fromSt.stationCode,
        to_code: toSt.stationCode,
        journey_date: journeyDate,
      },
    });
    // Reflect the search in the URL so it is shareable and survives reloads.
    const qs = new URLSearchParams({
      from: fromSt.stationCode,
      to: toSt.stationCode,
      fromName: fromSt.stationName,
      toName: toSt.stationName,
      date: journeyDate,
      ...(selectedClasses.length > 0
        ? { classes: selectedClasses.join(",") }
        : {}),
    });
    // Keep explicit booking rollout overrides when updating the shareable route.
    const currentParams = new URLSearchParams(window.location.search);
    for (const key of ["assisted_booking", "split_booking", "paywall"]) {
      const value = currentParams.get(key);
      if (value !== null) qs.set(key, value);
    }
    router.replace(`${pathname}?${qs.toString()}`, { scroll: false });
    setExpandSearch(false);
    setHasSearched(true);
    setSearchError(null);
    setSearchLoading(true);
    setV2DiscoveredEndToEndTrains(new Set());
    setV2DiscoveredPartialTrains(new Set());
    setV2CompletedScans(new Set());
    setV2InFlightScans(new Set());
    setV2ScanMetaMap(new Map());
    v2TrackedViewKeyRef.current = "";
    v2TrackedAutoScanKeyRef.current = "";
    setTrains([]);
    resetAlternates();
    setConnectingJourneys([]);
    setConnectingCorridorSupported(false);
    setConnectingLoading(true);

    void fetchConnectingTrains({
      from: fromSt.stationCode,
      to: toSt.stationCode,
      date: journeyDate,
      classes: selectedClasses.length > 0 ? selectedClasses : undefined,
    })
      .then((cRes) => {
        if (cRes?.isSupportedCorridor) {
          setConnectingCorridorSupported(true);
          setConnectingJourneys(cRes.journeys || []);
        } else {
          setConnectingCorridorSupported(false);
          setConnectingJourneys([]);
        }
      })
      .catch(() => {
        setConnectingCorridorSupported(false);
        setConnectingJourneys([]);
      })
      .finally(() => {
        setConnectingLoading(false);
      });

    bestTrainRequestRef.current?.abort();
    setBestTrainLoading(false);
    setBestTrainResult(null);
    setBestTrainError(null);
    setBestTrainProgress([]);
    setCachedBest(null);

    // Best-effort: fetch precomputed best seat in parallel with trains/search so it
    // never adds a sequential roundtrip or blocks the search loading spinner.
    let cachedBestController: AbortController | null = null;
    if (!acOnly && selectedClasses.length === 0) {
      cachedBestController = new AbortController();
      bestTrainRequestRef.current = cachedBestController;
      const { signal } = cachedBestController;
      void apiClient
        .get<CachedBestTrainResponse>("/api/booking-v2/best-trains/cached", {
          params: {
            from: fromSt.stationCode,
            to: toSt.stationCode,
            date: journeyDate,
          },
          signal,
        })
        .then((cr) => {
          if (signal.aborted) return;
          if (cr.data.cached) {
            console.info(
              `[best-seat] cache HIT ${fromSt.stationCode}→${toSt.stationCode} ${journeyDate} · train ${cr.data.best.train.trainNumber} · cachedAt ${cr.data.cachedAt}`,
            );
            setCachedBest({ best: cr.data.best, cachedAt: cr.data.cachedAt });
            trackAnalyticsEvent({
              name: "best_available_tickets_route_cache_viewed",
              properties: {
                from_code: fromSt.stationCode,
                to_code: toSt.stationCode,
                journey_date: journeyDate,
                train_number: cr.data.best.train.trainNumber,
                train_name: cr.data.best.train.trainName,
                is_complete: cr.data.best.isComplete,
                total_fare: cr.data.best.totalFare,
              },
            });
          } else {
            console.info(
              `[best-seat] cache MISS ${fromSt.stationCode}→${toSt.stationCode} ${journeyDate} — showing live-scan CTA`,
            );
          }
        })
        .catch(() => {
          /* cache is best-effort; a miss/error just falls back to the CTA */
        });
    }

    try {
      const r = await apiClient.get<{ data?: { trainList?: TrainListItem[] } }>(
        "/api/booking-v2/trains/search",
        {
          params: {
            from: fromSt.stationCode,
            to: toSt.stationCode,
            date: journeyDate,
            ...(selectedClasses.length > 0
              ? { classes: selectedClasses.join(",") }
              : {}),
          },
        },
      );
      const trainList = r.data?.data?.trainList ?? [];
      setTrains(trainList);

      // Pre-populate discovered split tickets from cached alternate paths
      const newScanMetaMap = new Map<string, TrainScanMeta>();
      const newEndToEnd = new Set<string>();
      const newPartial = new Set<string>();
      const cachedTrainNumbers = new Set<string>();
      for (const t of trainList) {
        if (t.cachedAlternatePath) {
          cachedTrainNumbers.add(t.trainNumber);
          if (
            t.cachedAlternatePath.legs &&
            t.cachedAlternatePath.legs.length > 0
          ) {
            const meta = extractScanMetaFromResult(t.cachedAlternatePath);
            newScanMetaMap.set(t.trainNumber, meta);
            if (meta.isComplete) {
              newEndToEnd.add(t.trainNumber);
            } else {
              newPartial.add(t.trainNumber);
            }
          }
        }
      }
      if (cachedTrainNumbers.size > 0) {
        setV2CompletedScans(
          (prev) => new Set([...prev, ...cachedTrainNumbers]),
        );
      }
      if (newScanMetaMap.size > 0) {
        setV2ScanMetaMap((prev) => new Map([...prev, ...newScanMetaMap]));
        setV2DiscoveredEndToEndTrains(
          (prev) => new Set([...prev, ...newEndToEnd]),
        );
        setV2DiscoveredPartialTrains(
          (prev) => new Set([...prev, ...newPartial]),
        );
      }
    } catch (e: unknown) {
      cachedBestController?.abort();
      let msg = chrome.searchFailed;
      if (e && typeof e === "object" && "response" in e) {
        const ax = e as { response?: { data?: { message?: string } } };
        msg = ax.response?.data?.message ?? msg;
      } else if (e instanceof Error) msg = e.message;
      setSearchError(msg);
    } finally {
      setSearchLoading(false);
      setExpandSearch(false);
    }
  }, [
    fromSt,
    toSt,
    journeyDate,
    acOnly,
    selectedClasses,
    resetAlternates,
    router,
    pathname,
    chrome,
  ]);

  const runSearch = useCallback(async () => {
    if (!fromSt || !toSt) {
      setSearchError(chrome.selectStations);
      return;
    }
    if (!journeyDate) {
      setSearchError(chrome.pickDate);
      return;
    }
    const dateError = getJourneyDateError(
      journeyDate,
      new Date(),
      journeyDateMessages(chrome),
    );
    if (dateError) {
      setSearchError(dateError);
      return;
    }
    if (v2InFlightScans.size > 0) {
      // Ticket scans stream per train; a new filter search discards them.
      setShowCancelScanConfirm(true);
      return;
    }
    await executeSearch();
  }, [fromSt, toSt, journeyDate, v2InFlightScans.size, executeSearch, chrome]);

  const runBestTrainSearch = useCallback(async () => {
    if (!submittedSearch || trains.length === 0) {
      setBestTrainError(chrome.scanFirst);
      return;
    }
    const {
      from: fromSt,
      to: toSt,
      date: journeyDate,
      classes: selectedClasses,
    } = submittedSearch;
    bestTrainRequestRef.current?.abort();
    const controller = new AbortController();
    bestTrainRequestRef.current = controller;

    setHasSearched(true);
    setBestTrainLoading(true);
    setBestTrainError(null);
    setBestTrainResult(null);
    setBestTrainProgress([]);

    // Only scan the top few listed trains — sending all 30–60 makes the backend
    // fan out an availability probe per train and blows up the scan time/cost.
    const scanTrains = trains.slice(0, BEST_TRAIN_SCAN_LIMIT);

    trackAnalyticsEvent({
      name: "best_train_search_clicked",
      properties: {
        from_code: fromSt.stationCode,
        to_code: toSt.stationCode,
        journey_date: journeyDate,
        ac_only: acOnly,
        selected_classes: selectedClasses,
        train_count: trains.length,
        scanned_count: scanTrains.length,
      },
    });

    try {
      const searchRequestId = newSearchRequestId();
      const resp = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/booking-v2/best-trains/stream`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Search-Request-Id": searchRequestId,
            ...(await authHeaders()),
          },
          credentials: creditsFetchCredentials(),
          signal: controller.signal,
          body: JSON.stringify({
            searchRequestId,
            from: fromSt.stationCode,
            to: toSt.stationCode,
            date: journeyDate,
            quota: "GN",
            acOnly,
            ...(selectedClasses.length > 0 ? { classes: selectedClasses } : {}),
            maxTrains: scanTrains.length,
            trains: scanTrains,
          }),
        },
      );

      try {
        await throwIfExhaustedResponse(resp);
      } catch (err) {
        if (err instanceof ExhaustedError) {
          openCreditsPaywall(err.info, {
            source: "best_trains",
            resume: {
              kind: "best_trains",
              from: fromSt.stationCode,
              to: toSt.stationCode,
              date: journeyDate,
              fromName: fromSt.stationName,
              toName: toSt.stationName,
              classes: selectedClasses.length > 0 ? selectedClasses : undefined,
            },
          });
          return;
        }
        throw err;
      }

      if (!resp.ok || !resp.body) {
        let msg = `Request failed (${resp.status})`;
        try {
          const j = (await resp.json()) as { message?: string };
          if (j.message) msg = j.message;
        } catch {
          /* ignore */
        }
        setBestTrainError(msg);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const msg = JSON.parse(trimmed) as {
              type: string;
              event?: BestTrainProgressEvent;
              data?: BestTrainSearchResult;
              message?: string;
            };
            if (msg.type === "progress" && msg.event) {
              setBestTrainProgress((prev) => [...prev, msg.event!]);
            } else if (msg.type === "result" && msg.data) {
              notifySearchCreditsUpdated();
              setBestTrainResult(msg.data);
              if (msg.data.results.length > 0) {
                setTrains((prev) => {
                  if (prev.length > 0) return prev;
                  return msg.data!.results.map((r) => r.train);
                });
              }
            } else if (msg.type === "error") {
              setBestTrainError(msg.message ?? chrome.unknownError);
            }
          } catch {
            /* malformed stream line */
          }
        }
      }
    } catch (e: unknown) {
      if (controller.signal.aborted) return;
      setBestTrainError(e instanceof Error ? e.message : chrome.requestFailed);
    } finally {
      if (bestTrainRequestRef.current === controller) {
        bestTrainRequestRef.current = null;
        setBestTrainLoading(false);
      }
    }
  }, [submittedSearch, trains, acOnly, openCreditsPaywall, chrome]);

  // Resume a search flow automatically after returning from Auth0 sign-in.
  useEffect(() => {
    if (
      didResumeAutoSearchRef.current ||
      !fromSt ||
      !toSt ||
      !journeyDate ||
      hasSearched ||
      searchLoading
    ) {
      return;
    }
    const pending = peekPendingCreditResume();
    if (
      !pending ||
      (pending.kind !== "train_scan" &&
        pending.kind !== "cached_preview" &&
        pending.kind !== "best_trains")
    ) {
      return;
    }
    if (
      pending.from !== fromSt.stationCode ||
      pending.to !== toSt.stationCode ||
      pending.date !== journeyDate
    ) {
      return;
    }
    didResumeAutoSearchRef.current = true;
    const timer = setTimeout(() => {
      void executeSearch();
    }, 0);
    return () => clearTimeout(timer);
  }, [fromSt, toSt, journeyDate, hasSearched, searchLoading, executeSearch]);

  const didAutoSearchRef = useRef(false);
  useEffect(() => {
    if (
      !autoSearch ||
      didAutoSearchRef.current ||
      !fromSt ||
      !toSt ||
      !journeyDate ||
      hasSearched ||
      searchLoading
    ) {
      return;
    }
    didAutoSearchRef.current = true;
    void executeSearch();
  }, [
    autoSearch,
    fromSt,
    toSt,
    journeyDate,
    hasSearched,
    searchLoading,
    executeSearch,
  ]);

  useEffect(() => {
    if (didResumeActionRef.current || !hasSearched || searchLoading) return;
    const pending = peekPendingCreditResume();
    if (
      !pending ||
      (pending.kind !== "train_scan" &&
        pending.kind !== "cached_preview" &&
        pending.kind !== "best_trains")
    ) {
      return;
    }
    didResumeActionRef.current = true;
    let active = true;
    void (async () => {
      const b = await fetchCreditBalance().catch(() => null);
      if (!active) return;
      const unlocked =
        !paywallEnabled ||
        b?.enforced === false ||
        b?.adminBypass ||
        (b?.paidBalance ?? 0) > 0 ||
        (b?.freeRemaining ?? 0) > 0;
      if (unlocked) {
        consumePendingCreditResume();
        if (pending.kind === "best_trains" && trains.length > 0) {
          void runBestTrainSearch();
        } else if (
          pending.kind === "train_scan" ||
          pending.kind === "cached_preview"
        ) {
          setResumeCardAction({
            trainNumber: pending.trainNumber,
            kind: pending.kind,
            seq: Date.now(),
          });
        }
        return;
      }
      if (b?.authenticated) {
        openCreditsPaywall(
          {
            freeRemaining: b.freeRemaining,
            paidBalance: b.paidBalance,
          },
          { source: pending.kind, resume: pending },
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [
    hasSearched,
    searchLoading,
    paywallEnabled,
    trains.length,
    runBestTrainSearch,
    openCreditsPaywall,
  ]);

  const bestTrainProgressSummary = useMemo(() => {
    const ready = [...bestTrainProgress]
      .reverse()
      .find((ev) => ev.type === "candidates_ready");
    const doneCount = bestTrainProgress.filter(
      (ev) => ev.type === "train_done",
    ).length;
    const total = ready?.type === "candidates_ready" ? ready.candidateCount : 0;
    const latestStarted = [...bestTrainProgress]
      .reverse()
      .find((ev) => ev.type === "train_started");
    return {
      doneCount,
      total,
      latest:
        latestStarted?.type === "train_started"
          ? `${latestStarted.trainNumber}${latestStarted.trainName ? ` ${latestStarted.trainName}` : ""}`
          : null,
    };
  }, [bestTrainProgress]);

  const journeyDateInputId = useId();

  const handleTabSwitch = (type: "route" | "pnr" | "seat") => {
    setSearchType(type);
    setExpandSearch(false);
    alt.reset();
    if (type === "pnr") {
      trackAnalyticsEvent({
        name: "search_pnr_feature_clicked",
        properties: {},
      });
    } else if (type === "seat") {
      trackAnalyticsEvent({
        name: "seat_status_feature_clicked",
        properties: {},
      });
    }
  };

  const tabLabel =
    searchType === "route"
      ? t.tabs.route
      : searchType === "pnr"
        ? t.tabs.pnr
        : t.tabs.seat;

  /** Compact mode: collapse hero + form into a sticky summary bar after search */
  const isCompact = hasSearched && searchType === "route" && !expandSearch;

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    console.info("[compact-search]", {
      hasSearched,
      searchLoading,
      expandSearch,
      isCompact,
      searchType,
      from: fromSt ? `${fromSt.stationCode} - ${fromSt.stationName}` : null,
      to: toSt ? `${toSt.stationCode} - ${toSt.stationName}` : null,
      fromQ,
      toQ,
      journeyDate,
      trainCount: trains.length,
    });
  }, [
    hasSearched,
    searchLoading,
    expandSearch,
    isCompact,
    searchType,
    fromSt,
    toSt,
    fromQ,
    toQ,
    journeyDate,
    trains.length,
  ]);

  return (
    <div className="min-h-[100dvh] min-h-screen bg-slate-50/50 text-gray-900 antialiased">
      <Suspense fallback={null}>
        <UrlSearchParamsSync onParams={handleUrlParams} />
      </Suspense>
      <Header
        lang={lang}
        nav={t.nav}
        showLanguage
        chrome={chrome}
        languageLabel={t.languageLabel}
      />

      {/* ── Compact search bar (desktop only after search; mobile uses the summary pill + sheet) ── */}
      {isCompact && (
        <div className="sticky top-[49px] z-[19] hidden border-b border-gray-200 bg-white/95 backdrop-blur-sm transition-all sm:block">
          <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2 sm:gap-2 sm:px-6 lg:max-w-4xl lg:gap-3">
            <div className="flex h-14 min-w-0 flex-1 items-stretch rounded-lg border border-gray-200 bg-gray-50 px-2 sm:px-2 lg:px-3">
              <StationFieldSimple
                compact
                label={t.form.from}
                placeholder={t.form.stationPlaceholder}
                query={fromQ}
                onUserType={handleFromUserType}
                value={fromSt}
                onSelect={(s) => {
                  setFromSt(s);
                  setFromQ(s.stationName);
                }}
                suggestions={fromSuggest}
                loading={fromLoad}
                pendingDebounce={fromQ !== fromDeb && fromQ.length >= 2}
                open={fromOpen}
                onOpenChange={openFrom}
                suggestError={fromSuggestError}
                className="border-0"
              />
              <svg
                className="h-3.5 w-3.5 shrink-0 self-center text-gray-400"
                aria-hidden="true"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
                />
              </svg>
              <StationFieldSimple
                compact
                label={t.form.to}
                placeholder={t.form.stationPlaceholder}
                query={toQ}
                onUserType={handleToUserType}
                value={toSt}
                onSelect={(s) => {
                  setToSt(s);
                  setToQ(s.stationName);
                }}
                suggestions={toSuggest}
                loading={toLoad}
                pendingDebounce={toQ !== toDeb && toQ.length >= 2}
                open={toOpen}
                onOpenChange={openTo}
                suggestError={toSuggestError}
                className="border-0"
              />
            </div>
            <div className="flex h-14 min-w-0 shrink-0 flex-col justify-center rounded-lg border border-gray-200 bg-gray-50 px-2 sm:px-2 lg:px-3">
              <label
                htmlFor={`compact-${journeyDateInputId}`}
                className="block text-[9px] font-bold uppercase tracking-wide text-gray-500"
              >
                {chrome.dateShort}
              </label>
              <JourneyDatePicker
                id={`compact-${journeyDateInputId}`}
                ariaLabel={t.form.date}
                restrictToBookingWindow
                value={journeyDate}
                onChange={handleJourneyDateChange}
                inputClassName="h-6 w-[108px] cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-slate-700 focus:ring-0 sm:w-[112px] sm:text-xs lg:w-[120px] lg:text-sm"
              />
            </div>
            <div className="flex h-14 min-w-0 shrink-0 flex-col justify-center rounded-lg border border-gray-200 bg-gray-50 px-2 sm:px-2 lg:px-3">
              <span className="block text-[9px] font-bold uppercase tracking-wide text-gray-500">
                {chrome.classLabel}
              </span>
              <TrainClassMultiSelect
                compact
                labels={classLabels}
                selectedClasses={selectedClasses}
                onChange={setSelectedClasses}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!searchLoading) void runSearch();
              }}
              disabled={searchLoading}
              className="inline-flex shrink-0 touch-manipulation items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/35 disabled:opacity-60 sm:px-3 sm:text-xs lg:px-5 lg:text-sm"
            >
              {searchLoading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                t.form.search
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── Mobile summary pill (opens the modify-search sheet) ── */}
      {isCompact && (
        <div className="sticky top-[49px] z-[19] border-b border-gray-200 bg-white/95 backdrop-blur-sm sm:hidden">
          <div className="mx-auto max-w-3xl px-4 py-2">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-label={chrome.modifySearch}
              className="w-full touch-manipulation rounded-full bg-slate-100 px-4 py-2 text-center transition hover:bg-slate-200"
            >
              <span className="block truncate text-sm font-bold text-slate-900">
                {submittedSearch?.from.stationCode ?? "—"} -{" "}
                {submittedSearch?.from.stationName ?? "—"}
                {" → "}
                {submittedSearch?.to.stationCode ?? "—"} -{" "}
                {submittedSearch?.to.stationName ?? "—"}
              </span>
              <span className="mt-0.5 block text-xs font-medium text-slate-500">
                {formatShortDate(submittedSearch?.date ?? null)}
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-0 xl:px-8">
        <div className="flex items-start justify-center gap-8">
          <div className="w-full min-w-0 max-w-3xl lg:max-w-4xl">
            <div
              className={cn(
                "mx-auto max-w-3xl px-4 sm:px-6 lg:max-w-4xl",
                isCompact ? "py-4" : "py-8",
              )}
            >
              {/* ── Hero headline (hidden in compact mode) ── */}
              {!isCompact && (
                <header className="mb-8">
                  <h1 className="text-balance text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                    {t.hero.titleLead}
                    <span className="text-blue-600">
                      {t.hero.titleHighlight}
                    </span>
                    {t.hero.titleTail}
                  </h1>
                  <p className="mt-2 max-w-2xl text-base text-slate-600">
                    {t.hero.subtitle}
                  </p>
                </header>
              )}

              <div className={cn("mb-2", !isCompact && "min-h-[148px]")}>
                {/* Tab Switcher (hidden in compact mode) */}
                {!isCompact && (
                  <div className="shadow-xs mb-4 flex max-w-[360px] rounded-xl border border-white/40 bg-slate-200/50 p-1 backdrop-blur-md sm:max-w-[440px]">
                    <button
                      type="button"
                      id="tabSearchRoute"
                      onClick={() => handleTabSwitch("route")}
                      className={`flex-1 touch-manipulation rounded-lg py-1.5 text-xs font-bold transition-all duration-200 sm:py-2 sm:text-sm ${
                        searchType === "route"
                          ? "shadow-xs scale-[1.01] bg-white text-blue-600"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.tabs.route}
                    </button>
                    <button
                      type="button"
                      id="tabSearchPnr"
                      onClick={() => handleTabSwitch("pnr")}
                      className={`flex-1 touch-manipulation rounded-lg py-1.5 text-xs font-bold transition-all duration-200 sm:py-2 sm:text-sm ${
                        searchType === "pnr"
                          ? "shadow-xs scale-[1.01] bg-white text-blue-600"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.tabs.pnr}
                    </button>
                    <button
                      type="button"
                      id="tabSeatStatus"
                      onClick={() => handleTabSwitch("seat")}
                      className={`flex-1 touch-manipulation rounded-lg py-1.5 text-xs font-bold transition-all duration-200 sm:py-2 sm:text-sm ${
                        searchType === "seat"
                          ? "shadow-xs scale-[1.01] bg-white text-blue-600"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.tabs.seat}
                    </button>
                  </div>
                )}

                <h2 className="sr-only">{tabLabel}</h2>
                {searchType === "seat" ? (
                  <ChartTimesFinder labels={t.landing.chart} />
                ) : searchType === "route" ? (
                  !isCompact && (
                    <>
                      <form
                        {...({
                          toolname: "search_train_tickets",
                          tooldescription:
                            "Search confirmed train tickets, alternate segment routes, and seat availability across Indian Railways.",
                        } as Record<string, unknown>)}
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!searchLoading) void runSearch();
                        }}
                        className="flex flex-col overflow-visible rounded-xl border border-gray-200 bg-gray-50/80 sm:flex-row sm:items-stretch"
                      >
                        <StationFieldSimple
                          className="rounded-t-xl sm:rounded-l-xl sm:rounded-tr-none"
                          name="fromStation"
                          toolParamDescription="Origin Indian Railways station code or name (e.g., NDLS, New Delhi)"
                          label={t.form.from}
                          placeholder={t.form.stationPlaceholder}
                          query={fromQ}
                          onUserType={handleFromUserType}
                          value={fromSt}
                          onSelect={(s) => {
                            setFromSt(s);
                            setFromQ(s.stationName);
                            trackAnalyticsEvent({
                              name: "search_from_selected",
                              properties: {
                                from_code: s.stationCode,
                                from_name: s.stationName,
                              },
                            });
                          }}
                          suggestions={fromSuggest}
                          loading={fromLoad}
                          pendingDebounce={
                            fromQ !== fromDeb && fromQ.length >= 2
                          }
                          open={fromOpen}
                          onOpenChange={openFrom}
                          suggestError={fromSuggestError}
                        />
                        <StationFieldSimple
                          name="toStation"
                          toolParamDescription="Destination Indian Railways station code or name (e.g., MMCT, Mumbai Central)"
                          label={t.form.to}
                          placeholder={t.form.stationPlaceholder}
                          query={toQ}
                          onUserType={handleToUserType}
                          value={toSt}
                          onSelect={(s) => {
                            setToSt(s);
                            setToQ(s.stationName);
                            trackAnalyticsEvent({
                              name: "search_to_selected",
                              properties: {
                                to_code: s.stationCode,
                                to_name: s.stationName,
                              },
                            });
                          }}
                          suggestions={toSuggest}
                          loading={toLoad}
                          pendingDebounce={toQ !== toDeb && toQ.length >= 2}
                          open={toOpen}
                          onOpenChange={openTo}
                          suggestError={toSuggestError}
                        />
                        <div className="z-10 min-w-0 flex-1 overflow-visible border-t border-gray-200 bg-white px-3 py-2.5 sm:flex-[1.35] sm:border-r sm:border-t-0 sm:px-2 sm:py-2 lg:flex-[1.5] lg:px-3">
                          <div className="flex items-end gap-2 sm:gap-1.5 lg:gap-2">
                            <div className="min-w-0 flex-1">
                              <label
                                htmlFor={journeyDateInputId}
                                className="mb-1 flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-gray-500"
                              >
                                <svg
                                  className="h-3.5 w-3.5 shrink-0 text-blue-600 sm:h-4 sm:w-4"
                                  aria-hidden="true"
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth={1.5}
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5a2.25 2.25 0 002.25-2.25m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5a2.25 2.25 0 012.25 2.25v7.5"
                                  />
                                </svg>
                                {t.form.date}
                              </label>
                              <JourneyDatePicker
                                id={journeyDateInputId}
                                name="journeyDate"
                                toolParamDescription="Departure date in YYYY-MM-DD or readable date format within the 60-day IRCTC advance booking window"
                                ariaLabel={t.form.date}
                                restrictToBookingWindow
                                value={journeyDate}
                                onChange={handleJourneyDateChange}
                                inputClassName="block w-full cursor-pointer truncate rounded-md border border-gray-300 bg-gray-50 py-3.5 pl-3 pr-2 text-base font-semibold text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 sm:py-2.5 sm:pl-2 sm:pr-1 sm:text-sm lg:py-4 lg:pl-3 lg:pr-2 lg:text-base"
                              />
                            </div>
                            <div className="w-[96px] shrink-0 sm:w-[76px] lg:w-[104px]">
                              <span className="mb-1 block whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                {chrome.classLabel}
                              </span>
                              <TrainClassMultiSelect
                                labels={classLabels}
                                selectedClasses={selectedClasses}
                                onChange={setSelectedClasses}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-stretch border-t border-gray-200 p-2 sm:border-t-0 sm:p-0">
                          <button
                            type="submit"
                            disabled={searchLoading}
                            className="inline-flex w-full touch-manipulation items-center justify-center rounded-b-xl bg-blue-600 px-4 py-4 text-center text-sm font-bold uppercase tracking-wide text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/35 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:min-w-[108px] sm:rounded-b-none sm:rounded-r-xl sm:px-3 sm:py-0 sm:text-xs lg:min-w-[128px] lg:px-5 lg:text-base"
                          >
                            {searchLoading ? (
                              <span className="inline-flex items-center gap-2">
                                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                                {t.form.searching}
                              </span>
                            ) : (
                              t.form.search
                            )}
                          </button>
                        </div>
                      </form>
                      <HomeTrustStrip
                        trustBadgeText={chrome.trustLive}
                        trustedByText={chrome.trustTravellers}
                        jugaadText={chrome.trustJugaad}
                        ariaLabel={chrome.trustAria}
                      />
                      <MakeMyTripMobileAdvert utmMedium="external_website_homepage" />
                    </>
                  )
                ) : (
                  <SearchPnrPanel
                    initialPnr={initialPnrParam}
                    copy={t.landing.pnrForm}
                  />
                )}
              </div>

              {searchError && (
                <div
                  className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
                  role="alert"
                >
                  <svg
                    className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path d="M10 .5a9.5 9.5 0 1 0 9.5 9.5A9.51 9.51 0 0 0 10 .5ZM10 15a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-4a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v5Z" />
                  </svg>
                  <span>{searchError}</span>
                </div>
              )}
              {hasSearched && searchType === "route" && (
                <fieldset className="mb-4 flex flex-wrap items-center gap-2">
                  <legend className="sr-only">{chrome.stops}</legend>
                  <span
                    aria-hidden="true"
                    className="mr-1 text-xs font-semibold text-slate-500"
                  >
                    {chrome.stops}
                  </span>
                  {(
                    [
                      ["direct", chrome.direct],
                      ["oneStop", chrome.oneStop],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className={cn(
                        "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors",
                        stopFilters[key]
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={stopFilters[key]}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setStopFilters((current) => ({
                            ...current,
                            [key]: checked,
                          }));
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>
              )}
              {hasSearched &&
                !searchLoading &&
                !searchError &&
                !stopFilters.direct &&
                (!stopFilters.oneStop ? (
                  <p role="status" className="mb-4 text-sm text-slate-600">
                    {chrome.selectStops}
                  </p>
                ) : !connectingLoading && !connectingCorridorSupported ? (
                  <p role="status" className="mb-4 text-sm text-slate-600">
                    {chrome.noOneStop}
                  </p>
                ) : null)}
              {searchLoading && (
                <TrainSearchSkeleton
                  fromCode={submittedSearch?.from.stationCode}
                  fromName={submittedSearch?.from.stationName}
                  toCode={submittedSearch?.to.stationCode}
                  toName={submittedSearch?.to.stationName}
                  chrome={chrome}
                />
              )}

              {/* Direct Trains Empty State */}
              {hasSearched &&
                !searchLoading &&
                !searchError &&
                displayTrains.length === 0 && (
                  <div
                    hidden={!stopFilters.direct}
                    className="mb-6 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700"
                    role="status"
                  >
                    {chrome.noDirect}
                  </div>
                )}

              {/* Train Search V2 (Skyscanner Experience) Top Progress Bar */}
              {hasSearched &&
                stopFilters.direct &&
                !searchLoading &&
                !searchError &&
                displayTrains.length > 0 && (
                  <TrainSearchV2ProgressBar
                    copy={t.landing.progress}
                    totalTrains={displayTrains.length}
                    scannedCount={v2CompletedScans.size}
                    totalToScan={v2Stats.totalToScan}
                    directAvailableCount={v2Stats.directAvailableCount}
                    splitSeatsFoundCount={v2TotalDiscoveredCount}
                    isLoading={v2IsLoading}
                  />
                )}

              {hasSearched &&
                !searchLoading &&
                flightBanner &&
                (!flightBannerInList || !stopFilters.direct) &&
                flightBanner}

              {/* Direct Trains List */}
              {!searchLoading && displayTrains.length > 0 && (
                <ul
                  hidden={!stopFilters.direct}
                  ref={v2TrainListAnimateRef}
                  className="space-y-2 sm:space-y-2.5"
                  role="list"
                  aria-label={chrome.directResults}
                >
                  {displayTrains.map((t, index) => (
                    <Fragment key={`v2-${t.trainNumber}`}>
                      {flightBannerInList &&
                        flightBanner &&
                        index === flightBannerIndex && (
                          <li key="flight-cheapest-banner">{flightBanner}</li>
                        )}
                      <TrainSearchV2Card
                        train={t}
                        journeyDate={submittedSearch?.date}
                        fromCode={submittedSearch?.from.stationCode}
                        fromName={submittedSearch?.from.stationName}
                        toCode={submittedSearch?.to.stationCode}
                        toName={submittedSearch?.to.stationName}
                        acOnly={acOnly}
                        selectedClasses={resultClasses}
                        autoScanEnabled={v2AutoScanTrainNumbers.has(
                          t.trainNumber,
                        )}
                        resumeAction={
                          resumeCardAction?.trainNumber === t.trainNumber
                            ? resumeCardAction
                            : null
                        }
                        onResumeHandled={() => setResumeCardAction(null)}
                        onOpenSchedule={(trainNumber, from, to) => {
                          setScheduleTrainNumber(trainNumber);
                          setScheduleHighlightFrom(from ?? "");
                          setScheduleHighlightTo(to ?? "");
                          setScheduleModalOpen(true);
                        }}
                        onOpenFullResultModal={({
                          trainNumber,
                          trainName,
                          avlClasses,
                          result,
                        }) => {
                          alt.showResult({
                            trainNumber,
                            trainName,
                            avlClasses,
                            result,
                            from: submittedSearch?.from.stationCode,
                            to: submittedSearch?.to.stationCode,
                            date: submittedSearch?.date,
                          });
                        }}
                        onSeatsDiscovered={handleV2SeatsDiscovered}
                        onScanStart={handleV2ScanStart}
                        onScanComplete={handleV2ScanComplete}
                        copy={landing.card}
                      />
                    </Fragment>
                  ))}
                  {flightBannerInList &&
                    flightBanner &&
                    flightBannerIndex >= displayTrains.length && (
                      <li key="flight-cheapest-banner">{flightBanner}</li>
                    )}
                </ul>
              )}

              {/* 1-Stop Connecting Trains Section */}
              {hasSearched &&
                !searchLoading &&
                (connectingCorridorSupported ||
                  connectingLoading ||
                  connectingJourneys.length > 0) && (
                  <section
                    hidden={!stopFilters.oneStop}
                    className={cn(
                      stopFilters.direct &&
                        "mt-8 border-t border-slate-200/80 pt-6",
                    )}
                    aria-label={chrome.connectingTitle}
                  >
                    <div className="mb-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                          <span>{chrome.connectingTitle}</span>
                          {connectingJourneys.length > 0 && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                              {fillTemplate(chrome.routesCount, {
                                n: connectingJourneys.length,
                              })}
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {connectingJourneys.length > 0
                            ? fillTemplate(chrome.connectingVia, {
                                stations: Array.from(
                                  new Set(
                                    connectingJourneys
                                      .map(
                                        (j) =>
                                          j.intermediateStationName ||
                                          j.intermediateStation,
                                      )
                                      .filter(Boolean),
                                  ),
                                ).join(", "),
                              })
                            : chrome.connectingFallback}
                        </p>
                      </div>

                      {connectingJourneys.some((j) => j.isFullyConfirmed) && (
                        <span className="shadow-2xs inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                          ⚡ {chrome.confirmedOptions}
                        </span>
                      )}
                    </div>

                    {connectingLoading ? (
                      <div className="shadow-xs rounded-xl border border-slate-200 bg-white p-6 text-center">
                        <span className="mb-2 inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
                        <p className="text-sm font-semibold text-slate-800">
                          {chrome.connectingSearch}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {chrome.connectingSearchHint}
                        </p>
                      </div>
                    ) : connectingJourneys.length > 0 ? (
                      <ul
                        className="space-y-2 sm:space-y-2.5"
                        role="list"
                        aria-label={chrome.connectingResults}
                      >
                        {connectingJourneys.map((j, idx) => (
                          <ConnectingTrainCard
                            key={j.id}
                            journey={j}
                            journeyDate={submittedSearch?.date}
                            fromCode={submittedSearch?.from.stationCode}
                            fromName={submittedSearch?.from.stationName}
                            toCode={submittedSearch?.to.stationCode}
                            toName={submittedSearch?.to.stationName}
                            selectedClasses={resultClasses}
                            acOnly={acOnly}
                            autoScanEnabled={idx === 0 && !j.isFullyConfirmed}
                            copy={t.landing.connecting}
                            onOpenFullResultModal={({
                              trainNumber,
                              trainName,
                              avlClasses,
                              result,
                            }) => {
                              alt.showResult({
                                trainNumber,
                                trainName,
                                avlClasses,
                                result,
                                from: submittedSearch?.from.stationCode,
                                to: submittedSearch?.to.stationCode,
                                date: submittedSearch?.date,
                              });
                            }}
                          />
                        ))}
                      </ul>
                    ) : (
                      <div
                        className="shadow-xs rounded-xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500"
                        role="status"
                      >
                        {chrome.noOneStop}
                      </div>
                    )}
                  </section>
                )}

              <SearchCreditsPaywall
                open={creditsPaywall.paywallOpen}
                balance={creditsPaywall.balance}
                exhaustion={creditsPaywall.exhaustion}
                pendingResume={creditsPaywall.pendingResume}
                source={creditsPaywall.paywallSource}
                onClose={() => {
                  creditsPaywall.closePaywall();
                  alt.clearPayment();
                }}
                onUnlocked={() => {
                  const resume = creditsPaywall.pendingResume;
                  creditsPaywall.handleUnlocked();
                  consumePendingCreditResume();
                  alt.clearPayment();
                  if (resume?.kind === "best_trains") {
                    void runBestTrainSearch();
                  } else if (
                    resume?.kind === "train_scan" ||
                    resume?.kind === "cached_preview"
                  ) {
                    setResumeCardAction({
                      trainNumber: resume.trainNumber,
                      kind: resume.kind,
                      seq: Date.now(),
                    });
                  } else {
                    void alt.retryLast();
                  }
                }}
              />
              {searchType === "route" &&
                (altResult || altError || (altLoading && altForTrain)) && (
                  <div
                    className="backdrop-blur-xs fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/50 sm:items-center sm:p-4"
                    role="presentation"
                    onClick={() => {
                      if (!altLoading) {
                        alt.reset();
                      }
                    }}
                  >
                    <div
                      className="animate-in slide-in-from-bottom sm:zoom-in-95 flex h-[92dvh] max-h-[92dvh] w-full flex-col overflow-hidden overscroll-contain rounded-t-2xl bg-white shadow-2xl duration-300 sm:h-auto sm:max-h-[88vh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-gray-200"
                      role="dialog"
                      aria-modal="true"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Mobile drag handle */}
                      <div className="flex shrink-0 justify-center pb-1 pt-2.5 sm:hidden">
                        <div className="h-1.5 w-12 rounded-full bg-slate-300" />
                      </div>
                      <AlternatePathContent
                        altForTrain={altForTrain}
                        altTrainName={altTrainName}
                        altAvlClasses={altAvlClasses}
                        altLoading={altLoading}
                        altResult={altResult}
                        altError={altError}
                        altProgress={altProgress}
                        journeyDate={submittedSearch?.date ?? null}
                        fromCode={submittedSearch?.from.stationCode}
                        toCode={submittedSearch?.to.stationCode}
                        isAdminUser={isAdminUser}
                        shareBusy={altShareBusy}
                        onShare={() => void shareAlternatePathScreenshot()}
                        captureRef={altAlternatePathCaptureRef}
                        hideSearchAllTrainsBanner={true}
                        source="skyscanner_search_experiment"
                        onClose={alt.reset}
                        onRefresh={alt.refresh}
                        onOpenSchedule={(trainNumber, from, to) => {
                          setScheduleTrainNumber(trainNumber);
                          setScheduleHighlightFrom(from);
                          setScheduleHighlightTo(to);
                          setScheduleModalOpen(true);
                        }}
                      />
                    </div>
                  </div>
                )}
            </div>
            {/* Homepage content (ads + SEO) is first-landing only — hidden once a search has begun */}
            {!hasSearched && (
              <div className="content-visibility-auto">
                {searchType === "route" && (
                  <HowSplitBookingWorks copy={t.landing.split} />
                )}
                {searchType === "pnr" && (
                  <HowPnrAlternateWorks copy={t.landing.pnrHow} />
                )}
                {searchType === "pnr" ? (
                  <HomePnrSeoContent copy={t.landing.pnrSeo} seo={t.seo} />
                ) : (
                  <>
                    <HomeFeaturedGuides
                      guides={featuredGuides}
                      copy={t.landing.guides}
                      blogHref={lang === "en" ? "/blog" : `/blog/${lang}`}
                    />
                    <HomeSeoContent t={t.seo} lang={lang} />
                  </>
                )}
                <HomeBannerAd zoneId="12090034" />
              </div>
            )}
          </div>

          <aside className="sticky top-20 hidden shrink-0 pt-8 xl:block">
            <MakeMyTripSideAdvert utmMedium="external_website_homepage" />
          </aside>
        </div>
      </div>
      <TrainScheduleBottomSheet
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        trainNumber={scheduleTrainNumber}
        highlightFrom={scheduleHighlightFrom}
        highlightTo={scheduleHighlightTo}
      />
      {showCancelScanConfirm && (
        <div
          className="backdrop-blur-xs fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="presentation"
          onClick={() => setShowCancelScanConfirm(false)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-scan-confirm-title"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setShowCancelScanConfirm(false);
            }}
          >
            <h3
              id="cancel-scan-confirm-title"
              className="text-base font-bold text-slate-900 sm:text-lg"
            >
              {chrome.cancelTitle}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {fillTemplate(
                v2InFlightScans.size === 1
                  ? chrome.cancelBodyOne
                  : chrome.cancelBodyMany,
                { n: v2InFlightScans.size },
              )}
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setShowCancelScanConfirm(false)}
                className="inline-flex min-h-[44px] touch-manipulation items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                {chrome.cancelKeep}
              </button>
              <button
                type="button"
                onClick={() => {
                  trackAnalyticsEvent({
                    name: "train_search_v2_scan_cancel_confirmed",
                    properties: {
                      cancelled_scans: v2InFlightScans.size,
                    },
                  });
                  setV2InFlightScans(new Set());
                  setShowCancelScanConfirm(false);
                  void executeSearch();
                }}
                className="inline-flex min-h-[44px] touch-manipulation items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
              >
                {chrome.cancelYes}
              </button>
            </div>
          </div>
        </div>
      )}
      {mobileSheetOpen && (
        <MobileModifySearchSheet
          onClose={() => setMobileSheetOpen(false)}
          from={{
            query: fromQ,
            onUserType: handleFromUserType,
            value: fromSt,
            onSelect: (s) => {
              setFromSt(s);
              setFromQ(s.stationName);
            },
            suggestions: fromSuggest,
            loading: fromLoad,
            pending: fromQ !== fromDeb && fromQ.length >= 2,
            open: fromOpen,
            onOpenChange: openFrom,
            suggestError: fromSuggestError,
          }}
          to={{
            query: toQ,
            onUserType: handleToUserType,
            value: toSt,
            onSelect: (s) => {
              setToSt(s);
              setToQ(s.stationName);
            },
            suggestions: toSuggest,
            loading: toLoad,
            pending: toQ !== toDeb && toQ.length >= 2,
            open: toOpen,
            onOpenChange: openTo,
            suggestError: toSuggestError,
          }}
          onSwap={swapStations}
          journeyDate={journeyDate}
          onDateChange={handleJourneyDateChange}
          selectedClasses={selectedClasses}
          onSelectedClassesChange={setSelectedClasses}
          searchLoading={searchLoading}
          onSearch={() => {
            setMobileSheetOpen(false);
            if (!searchLoading) void runSearch();
          }}
          form={t.form}
          chrome={chrome}
          classLabels={classLabels}
        />
      )}
      {flightOffer && (
        <FlightCallbackDialog
          open={flightDialogOpen}
          onClose={() => setFlightDialogOpen(false)}
          quote={{
            originAirportIata: flightOffer.fromIata,
            destinationAirportIata: flightOffer.toIata,
            travelDate: flightOffer.date,
            quotedFare: flightOffer.fare,
            airline: flightOffer.carrier,
            flightNumbers: flightOffer.flightNumbers,
          }}
          copy={landing.flights}
        />
      )}
    </div>
  );
}

export function HomeClient({
  lang,
  t,
  featuredGuides = [],
  autoSearch = false,
}: {
  lang: string;
  t: HomeStrings;
  featuredGuides?: FeaturedGuide[];
  autoSearch?: boolean;
}) {
  return (
    <BookingV2PageContent
      lang={lang}
      t={t}
      featuredGuides={featuredGuides}
      autoSearch={autoSearch}
    />
  );
}
