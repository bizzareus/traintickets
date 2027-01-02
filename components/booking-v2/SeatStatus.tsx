"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api";
import {
  canAutoLoadChartVacancy,
  chartVacancyMinOffsetDays,
  parseChartVacancyQuery,
  resolveChartVacancyStation,
} from "@/lib/chart-vacancy/chartVacancyQuery";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { JourneyDatePicker } from "@/components/booking-v2/JourneyDatePicker";
import { getAdvanceReservationWindow } from "@/lib/advanceReservation";
import { CoachBlueprintMap } from "@/components/chart-vacancy/CoachBlueprintMap";
import { TrainRakeStrip } from "@/components/chart-vacancy/TrainRakeStrip";
import type {
  CoachCompositionResponse,
  CoachOption,
} from "@/lib/chart-vacancy/coachLayout";

import {
  type StationRow,
  fetchStationSuggestions,
  getCachedStationSuggestions,
} from "@/lib/stationCacheClient";

// ---------------------------------------------------------------------------
// Types & Helpers
// ---------------------------------------------------------------------------

type TrainOption = { number: string; label: string };

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

// ---------------------------------------------------------------------------
// TrainAutocomplete
// ---------------------------------------------------------------------------

function TrainAutocomplete({
  value,
  onSelect,
}: {
  value: TrainOption | null;
  onSelect: (t: TrainOption) => void;
}) {
  // `label` already includes the train number (e.g. "12958 - SWRAN J RAJDHANI"),
  // so show it as-is rather than prefixing the number again.
  const [query, setQuery] = useState(value ? value.label : "");
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<TrainOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const listboxId = useId();
  const debounced = useDebounced(query, 700);

  useEffect(() => {
    if (value) setQuery(value.label);
  }, [value]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    const q = debounced.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiClient
      .get<TrainOption[]>("/api/irctc/trains", { params: { q } })
      .then((r) => {
        if (!cancelled) setSuggestions(r.data ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load trains. Try again.");
          setSuggestions([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  const showList = open && debounced.trim().length >= 2;

  return (
    <div ref={wrapRef} className="relative">
      <label
        id={`${inputId}-label`}
        htmlFor={inputId}
        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-500"
      >
        Train number / name
      </label>
      <input
        id={inputId}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-labelledby={`${inputId}-label`}
        aria-expanded={showList}
        aria-controls={listboxId}
        aria-autocomplete="list"
        placeholder="e.g. 12958 or Rajdhani"
        value={query}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {showList && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-52 overflow-auto rounded-lg border border-gray-200 bg-white shadow-xl"
        >
          {loading && (
            <li className="flex items-center gap-2 px-3 py-2.5 text-sm text-gray-500">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
              Loading…
            </li>
          )}
          {!loading && error && (
            <li className="px-3 py-2.5 text-sm text-red-600">{error}</li>
          )}
          {!loading && !error && suggestions.length === 0 && (
            <li className="px-3 py-2.5 text-sm text-gray-500">
              No trains found.
            </li>
          )}
          {suggestions.map((t) => (
            <li key={t.number}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50 focus:bg-blue-50 focus:outline-none"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(t);
                  setQuery(t.label);
                  setOpen(false);
                }}
              >
                <span className="text-gray-700">{t.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// StationField
// ---------------------------------------------------------------------------

function StationField({
  label,
  placeholder,
  value,
  onSelect,
  onClear,
  allowedStations,
}: {
  label: string;
  placeholder?: string;
  value: StationRow | null;
  onSelect: (s: StationRow) => void;
  onClear?: () => void;
  allowedStations?: StationRow[];
}) {
  const [query, setQuery] = useState(
    value ? `${value.stationCode} - ${value.stationName}` : "",
  );
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<StationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const listboxId = useId();
  const debounced = useDebounced(query, 700);

  useEffect(() => {
    setQuery(value ? `${value.stationCode} - ${value.stationName}` : "");
  }, [value]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    const q = debounced.trim();
    if (q.length < 2 && !allowedStations) {
      setSuggestions([]);
      setError(null);
      return;
    }

    if (allowedStations) {
      if (q.length === 0) {
        setSuggestions(allowedStations);
      } else {
        const lowerQ = q.toLowerCase();
        setSuggestions(
          allowedStations.filter(
            (s) =>
              s.stationCode.toLowerCase().includes(lowerQ) ||
              s.stationName.toLowerCase().includes(lowerQ),
          ),
        );
      }
      return;
    }

    const cached = getCachedStationSuggestions(q);
    if (cached) {
      setSuggestions(cached);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchStationSuggestions(q)
      .then((list) => {
        if (!cancelled) setSuggestions(list);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load stations. Try again.");
          setSuggestions([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, allowedStations]);

  const showList =
    open && (allowedStations ? true : debounced.trim().length >= 2);

  return (
    <div ref={wrapRef} className="relative">
      <label
        id={`${inputId}-label`}
        htmlFor={inputId}
        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-500"
      >
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-labelledby={`${inputId}-label`}
        aria-expanded={showList}
        aria-controls={listboxId}
        aria-autocomplete="list"
        placeholder={placeholder ?? "Search station…"}
        value={query}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        onChange={(e) => {
          const nextVal = e.target.value;
          setQuery(nextVal);
          setOpen(true);
          if (nextVal.trim() === "" && value && onClear) {
            onClear();
          }
        }}
        onFocus={() => setOpen(true)}
      />
      {showList && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1 max-h-52 overflow-auto rounded-lg border border-gray-200 bg-white shadow-xl"
        >
          {loading && (
            <li className="flex items-center gap-2 px-3 py-2.5 text-sm text-gray-500">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
              Loading…
            </li>
          )}
          {!loading && error && (
            <li className="px-3 py-2.5 text-sm text-red-600">{error}</li>
          )}
          {!loading && !error && suggestions.length === 0 && (
            <li className="px-3 py-2.5 text-sm text-gray-500">
              No stations found. Try another spelling.
            </li>
          )}
          {suggestions.map((s) => (
            <li key={s.stationCode}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50 focus:bg-blue-50 focus:outline-none"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(s);
                  setQuery(`${s.stationCode} - ${s.stationName}`);
                  setOpen(false);
                }}
              >
                <span className="font-bold text-blue-700">{s.stationCode}</span>
                <span className="ml-2 text-gray-600">— {s.stationName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SeatStatus() {
  const searchParams = useSearchParams();
  const deepLink = useMemo(
    () => parseChartVacancyQuery(searchParams),
    [searchParams],
  );
  const autoLoadLayout = canAutoLoadChartVacancy(deepLink);
  const deepLinkKey = `${deepLink.trainNo ?? ""}:${deepLink.date ?? ""}:${deepLink.from ?? ""}:${deepLink.to ?? ""}`;
  const autoLoadedRef = useRef<string | null>(null);
  const trainPickedRef = useRef(false);

  const [selectedTrain, setSelectedTrain] = useState<TrainOption | null>(null);
  const [journeyDate, setJourneyDate] = useState<string | null>(deepLink.date);
  const [stationChoice, setStationChoice] = useState<
    StationRow | null | undefined
  >(undefined);
  const [destinationChoice, setDestinationChoice] = useState<
    StationRow | null | undefined
  >(undefined);
  const [coaches, setCoaches] = useState<CoachOption[]>([]);
  const [coachesLoading, setCoachesLoading] = useState(false);
  const [coachesError, setCoachesError] = useState<string | null>(null);
  const [coachesErrorKind, setCoachesErrorKind] = useState<
    "connection" | "other"
  >("other");
  // Bumping this re-runs the coach-list loader effect (used by "Try again").
  const [coachReloadKey, setCoachReloadKey] = useState(0);
  const [coachChoice, setCoachChoice] = useState<
    CoachOption | null | undefined
  >(undefined);
  const [seatNumber, setSeatNumber] = useState("");

  const [result, setResult] = useState<{
    data: CoachCompositionResponse;
    classCode: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingCoachName, setLoadingCoachName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "connection" => IRCTC/Akamai was flaky (503 / network) and it's worth just
  // retrying the same request; "other" => a real problem (bad input, chart not
  // prepared) where retrying won't help.
  const [errorKind, setErrorKind] = useState<"connection" | "other">("other");
  const requestIdRef = useRef(0);

  const [trainStations, setTrainStations] = useState<StationRow[] | null>(null);

  const stationMap = useMemo(
    () =>
      Object.fromEntries(
        trainStations?.map((s) => [s.stationCode, s.stationName]) ?? [],
      ),
    [trainStations],
  );

  const dateInputId = useId();
  const coachSelectId = useId();
  const seatInputId = useId();
  const todayYmd = getAdvanceReservationWindow().minDate;

  useEffect(() => {
    if (!selectedTrain) {
      setTrainStations(null);
      return;
    }
    let cancelled = false;
    setTrainStations(null);
    apiClient
      .get<{ stationList?: StationRow[] }>(
        `/api/irctc/schedule/${selectedTrain.number}`,
      )
      .then((r) => {
        if (!cancelled && r.data?.stationList) {
          setTrainStations(r.data.stationList);
        }
      })
      .catch(() => {
        if (!cancelled) setTrainStations(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTrain]);

  const deepLinkStation = useMemo(
    () => resolveChartVacancyStation(deepLink.from, trainStations),
    [trainStations, deepLink.from],
  );
  const deepLinkDestination = useMemo(
    () => resolveChartVacancyStation(deepLink.to, trainStations),
    [trainStations, deepLink.to],
  );
  const station = stationChoice !== undefined ? stationChoice : deepLinkStation;
  const destination =
    destinationChoice !== undefined ? destinationChoice : deepLinkDestination;

  const destinationStations = useMemo(() => {
    if (!trainStations || !station) return trainStations ?? undefined;
    const idx = trainStations.findIndex(
      (s) => s.stationCode === station.stationCode,
    );
    if (idx === -1) return trainStations;
    return trainStations.slice(idx + 1);
  }, [trainStations, station]);

  useEffect(() => {
    if (deepLink.date) return;
    setJourneyDate(todayYmd);
  }, [deepLink.date, todayYmd]);

  useEffect(() => {
    const trainNo = deepLink.trainNo;
    if (!trainNo) return;
    let cancelled = false;
    apiClient
      .get<TrainOption[]>("/api/irctc/trains", { params: { q: trainNo } })
      .then((r) => {
        if (cancelled || trainPickedRef.current) return;
        const match = (r.data ?? []).find(
          (train) =>
            train.number === trainNo ||
            train.number.padStart(5, "0") === trainNo.padStart(5, "0"),
        );
        setSelectedTrain(match ?? { number: trainNo, label: trainNo });
      })
      .catch(() => {
        if (!cancelled && !trainPickedRef.current) {
          setSelectedTrain({ number: trainNo, label: trainNo });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [deepLink.trainNo]);

  // Fetch coach list from trainComposition when train+date+station ready
  const boardingStation = station?.stationCode;
  useEffect(() => {
    if (!selectedTrain || !journeyDate || !boardingStation) {
      setCoaches([]);
      setCoachChoice(undefined);
      setCoachesError(null);
      setCoachesLoading(false);
      return;
    }
    let cancelled = false;
    setCoachesLoading(true);
    setCoachesError(null);
    setCoaches([]);
    setCoachChoice(undefined);

    apiClient
      .post<{
        cdd?: CoachOption[];
        error?: string | null;
      }>("/api/irctc/train-composition", {
        trainNo: selectedTrain.number,
        jDate: journeyDate,
        boardingStation,
      })
      .then((r) => {
        if (cancelled) return;
        const cdd = r.data?.cdd ?? [];
        if (cdd.length === 0) {
          setCoachesErrorKind("other");
          setCoachesError(
            r.data?.error ??
              "No coach data available. Chart may not be prepared yet.",
          );
        } else {
          setCoaches(cdd);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          const status = (e as { response?: { status?: number } })?.response
            ?.status;
          setCoachesErrorKind(
            status == null || status >= 500 ? "connection" : "other",
          );
          const msg =
            (e as { response?: { data?: { message?: string } } })?.response
              ?.data?.message ??
            (e as { message?: string })?.message ??
            "Failed to fetch coach list.";
          setCoachesError(String(msg));
        }
      })
      .finally(() => {
        if (!cancelled) setCoachesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTrain, journeyDate, boardingStation, coachReloadKey]);

  const resetResult = useCallback(() => {
    requestIdRef.current += 1;
    setResult(null);
    setError(null);
    setLoading(false);
    setLoadingCoachName(null);
  }, []);

  const fetchCoach = useCallback(
    async (coach: CoachOption) => {
      if (!selectedTrain || !journeyDate || !station) return;
      const reqId = ++requestIdRef.current;
      setResult(null);
      setLoading(true);
      setLoadingCoachName(coach.coachName);
      setError(null);
      try {
        const res = await apiClient.post<CoachCompositionResponse>(
          "/api/irctc/coach-composition",
          {
            trainNo: selectedTrain.number,
            boardingStation: station.stationCode,
            remoteStation: destination
              ? destination.stationCode
              : station.stationCode,
            trainSourceStation: station.stationCode,
            jDate: journeyDate,
            coach: coach.coachName,
            cls: coach.classCode,
          },
        );
        if (requestIdRef.current !== reqId) return;
        const data = res.data;
        if (data.error) {
          setResult(null);
          setErrorKind("other");
          setError(data.error);
          trackAnalyticsEvent({
            name: "seat_status_checked",
            properties: {
              success: false,
              train_number: selectedTrain.number,
              coach: coach.coachName,
              error: data.error,
            },
          });
        } else {
          setResult({ data, classCode: coach.classCode });
          trackAnalyticsEvent({
            name: "seat_status_checked",
            properties: {
              success: true,
              train_number: selectedTrain.number,
              coach: coach.coachName,
            },
          });
        }
      } catch (e) {
        if (requestIdRef.current !== reqId) return;
        setResult(null);
        const status = (e as { response?: { status?: number } })?.response
          ?.status;
        // 503 (IRCTC unreachable after backend retries) or a bare network error
        // (no response) => transient, offer a retry. 4xx => a real client error.
        const isConnection = status == null || status >= 500;
        setErrorKind(isConnection ? "connection" : "other");
        const msg =
          (
            e as {
              response?: { data?: { message?: string } };
              message?: string;
            }
          )?.response?.data?.message ??
          (e as { message?: string })?.message ??
          "Failed to fetch seat status.";
        setError(String(msg));
        trackAnalyticsEvent({
          name: "seat_status_checked",
          properties: {
            success: false,
            train_number: selectedTrain?.number,
            coach: coach.coachName,
            error: String(msg),
          },
        });
      } finally {
        if (requestIdRef.current === reqId) {
          setLoading(false);
          setLoadingCoachName(null);
        }
      }
    },
    [selectedTrain, journeyDate, station, destination],
  );

  const selectedCoach = useMemo(() => {
    if (coachChoice !== undefined) return coachChoice;
    if (!autoLoadLayout || coaches.length === 0) return null;
    return coaches.find((item) => (item.vacantBerths ?? 0) > 0) ?? coaches[0];
  }, [coachChoice, autoLoadLayout, coaches]);

  useEffect(() => {
    if (!autoLoadLayout || !selectedCoach || coachesLoading) return;
    const layoutKey = `${deepLinkKey}:${station?.stationCode ?? ""}:${destination?.stationCode ?? ""}`;
    if (autoLoadedRef.current === layoutKey) return;
    autoLoadedRef.current = layoutKey;
    void fetchCoach(selectedCoach);
  }, [
    autoLoadLayout,
    selectedCoach,
    coachesLoading,
    deepLinkKey,
    fetchCoach,
    station?.stationCode,
    destination?.stationCode,
  ]);

  const canSubmit =
    !!selectedTrain &&
    !!journeyDate &&
    !!station &&
    !!selectedCoach &&
    !loading;

  const handleCheck = useCallback(() => {
    if (!canSubmit || !selectedCoach) return;
    void fetchCoach(selectedCoach);
  }, [canSubmit, selectedCoach, fetchCoach]);

  const handleRakeCoachSelect = useCallback(
    (coach: CoachOption) => {
      setCoachChoice(coach);
      void fetchCoach(coach);
    },
    [fetchCoach],
  );

  const highlightBerthNo = useMemo(() => {
    const n = parseInt(seatNumber, 10);
    return !isNaN(n) && n > 0 ? n : null;
  }, [seatNumber]);

  return (
    <div className="space-y-5">
      {/* Form card */}
      <div className="overflow-visible rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="grid gap-0 divide-y divide-gray-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3.5">
            <TrainAutocomplete
              value={selectedTrain}
              onSelect={(t) => {
                trainPickedRef.current = true;
                setSelectedTrain(t);
                resetResult();
              }}
            />
          </div>
          <div className="px-4 py-3.5">
            <label
              htmlFor={dateInputId}
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-500"
            >
              Date of journey
            </label>
            <JourneyDatePicker
              id={dateInputId}
              ariaLabel="Date of journey"
              value={journeyDate}
              restrictToBookingWindow
              minOffsetDays={chartVacancyMinOffsetDays(journeyDate, todayYmd)}
              inputClassName="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              onChange={(ymd) => {
                setJourneyDate(ymd);
                resetResult();
              }}
            />
          </div>
        </div>

        <div className="grid gap-0 divide-y divide-gray-100 border-t border-gray-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3.5">
            <StationField
              label="Boarding station"
              value={station}
              allowedStations={trainStations ?? undefined}
              onSelect={(s) => {
                setStationChoice(s);
                resetResult();
              }}
            />
          </div>
          <div className="px-4 py-3.5">
            <StationField
              label="Destination station (optional)"
              placeholder="Leave empty for all"
              value={destination}
              allowedStations={destinationStations ?? undefined}
              onSelect={(s) => {
                setDestinationChoice(s);
                resetResult();
              }}
              onClear={() => {
                setDestinationChoice(null);
                resetResult();
              }}
            />
          </div>
        </div>

        {/* Coach + optional seat number, side by side */}
        <div className="grid gap-0 divide-y divide-gray-100 border-t border-gray-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3.5">
            <label
              htmlFor={coachSelectId}
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-500"
            >
              Coach
            </label>
            {coachesLoading ? (
              <div className="flex h-[42px] w-full items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-500">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
                <span>Loading coaches…</span>
              </div>
            ) : coachesError ? (
              coachesErrorKind === "connection" ? (
                <div className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                  <span className="truncate font-medium">
                    IRCTC connection issue
                  </span>
                  <button
                    type="button"
                    onClick={() => setCoachReloadKey((k) => k + 1)}
                    className="shrink-0 font-bold text-amber-900 underline hover:text-amber-950"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="flex min-h-[42px] w-full items-center rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                  {coachesError}
                </div>
              )
            ) : coaches.length === 0 ? (
              <select
                id={coachSelectId}
                aria-label="Coach"
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm font-medium text-gray-400"
              >
                <option>
                  {selectedTrain && journeyDate && station
                    ? "No coaches found"
                    : "Select train, date & station first"}
                </option>
              </select>
            ) : (
              <select
                id={coachSelectId}
                aria-label="Coach"
                value={selectedCoach?.coachName ?? ""}
                onChange={(e) => {
                  const c = coaches.find(
                    (co) => co.coachName === e.target.value,
                  );
                  setCoachChoice(c ?? null);
                  resetResult();
                }}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">Select coach…</option>
                {coaches.map((c) => (
                  <option key={c.coachName} value={c.coachName}>
                    {c.coachName} ({c.classCode})
                    {c.vacantBerths > 0 ? ` (${c.vacantBerths} vacant)` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="px-4 py-3.5">
            <label
              htmlFor={seatInputId}
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-gray-500"
            >
              Seat / berth no.{" "}
              <span className="font-normal normal-case text-gray-400">
                (optional)
              </span>
            </label>
            <input
              id={seatInputId}
              type="number"
              min={1}
              aria-label="Seat or berth number"
              placeholder="e.g. 23"
              value={seatNumber}
              onChange={(e) => setSeatNumber(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {/* CTA */}
        <div className="border-t border-gray-100 px-4 py-3.5">
          <button
            type="button"
            id="seatStatusCheckBtn"
            onClick={handleCheck}
            disabled={!canSubmit}
            className="inline-flex w-full touch-manipulation items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold uppercase tracking-wide text-white shadow-sm transition-all hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Checking…
              </span>
            ) : (
              "Check berths"
            )}
          </button>
        </div>
      </div>

      {/* Interactive miniature train rake strip */}
      {coaches.length > 0 && (
        <TrainRakeStrip
          coaches={coaches}
          selectedCoachName={selectedCoach?.coachName ?? null}
          loadingCoachName={loadingCoachName}
          onSelectCoach={handleRakeCoachSelect}
        />
      )}

      {/* Connection trouble — worth just retrying the same request */}
      {error && errorKind === "connection" && (
        <div
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="alert"
        >
          <svg
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-500"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M10 .5a9.5 9.5 0 1 0 9.5 9.5A9.51 9.51 0 0 0 10 .5ZM10 15a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-4a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v5Z" />
          </svg>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Trouble connecting to IRCTC servers</p>
            <p className="mt-0.5 text-amber-800">
              IRCTC didn&apos;t respond just now. This is usually temporary —
              please try again.
            </p>
            <button
              type="button"
              onClick={handleCheck}
              disabled={loading}
              className="mt-2.5 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700 focus:outline-none focus:ring-4 focus:ring-amber-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Retrying…
                </>
              ) : (
                "Try again"
              )}
            </button>
          </div>
        </div>
      )}

      {/* Real error — retrying won't help */}
      {error && errorKind !== "connection" && (
        <div
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          role="alert"
        >
          <svg
            className="mt-0.5 h-5 w-5 shrink-0 text-red-500"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M10 .5a9.5 9.5 0 1 0 9.5 9.5A9.51 9.51 0 0 0 10 .5ZM10 15a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-4a1 1 0 0 1-2 0V6a1 1 0 0 1 2 0v5Z" />
          </svg>
          <div>
            <p className="font-semibold">Could not fetch seat status</p>
            <p className="mt-0.5 text-red-700">{error}</p>
            <p className="mt-1 text-xs text-red-600">
              The chart may not be prepared yet, or the train/date combination
              is invalid.
            </p>
          </div>
        </div>
      )}

      {/* Loading state when switching or checking a coach */}
      {loading && loadingCoachName && !result && (
        <div
          className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-10 text-sm font-semibold text-slate-600 shadow-sm"
          role="status"
        >
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
          <span>Loading berth map for coach {loadingCoachName}…</span>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Header */}
          <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-4 text-white">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {result.classCode && (
                  <span className="rounded bg-blue-500 px-2 py-0.5 text-xs font-black uppercase tracking-wider">
                    {result.classCode}
                  </span>
                )}
                <span className="text-lg font-black tracking-tight">
                  {result.data.coachName}
                </span>
                <span className="text-slate-400">—</span>
                <span className="text-sm font-semibold text-slate-300">
                  {selectedTrain?.label}
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>
                  {station?.stationCode}
                  {destination ? ` → ${destination.stationCode}` : ""}
                </span>
                <span>·</span>
                <span>
                  {journeyDate
                    ? new Date(journeyDate).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : ""}
                </span>
                {highlightBerthNo !== null && (
                  <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    Berth {highlightBerthNo} highlighted
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={resetResult}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close results"
            >
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </div>

          {/* Interactive coach map */}
          <div className="p-4 sm:p-5">
            <CoachBlueprintMap
              key={`${result.data.coachName}:${result.classCode}`}
              data={result.data}
              classCode={result.classCode}
              stationMap={stationMap}
              highlightBerthNo={highlightBerthNo}
              bookUrl={`https://www.irctc.co.in/nget/redirect?from=${station?.stationCode ?? ""}&to=${destination?.stationCode ?? station?.stationCode ?? ""}&trainNo=${selectedTrain?.number ?? ""}&class=${result.classCode}&page=train-chart`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
