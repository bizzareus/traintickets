"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import {
  authHeaders,
  creditsFetchCredentials,
  newSearchRequestId,
  notifySearchCreditsUpdated,
  throwIfExhaustedResponse,
  ExhaustedError,
  type ExhaustionInfo,
} from "@/lib/search-credits";
import type {
  AlternatePathProgressEvent,
  AlternatePathsResponse,
  TrainListItem,
} from "./alternatePathsTypes";

interface UseAlternatePathsOptions {
  /** When true, AC-only classes are requested. Defaults to false. */
  acOnly?: boolean;
  /** Filter alternate search to only these travel classes. */
  selectedClasses?: string[];
}

export interface UseAlternatePathsResult {
  altForTrain: string | null;
  altTrainName: string | null;
  altAvlClasses: string[] | undefined;
  altLoading: boolean;
  altResult: AlternatePathsResponse | null;
  altError: string | null;
  altProgress: AlternatePathProgressEvent[];
  findAlternates: (
    t: TrainListItem,
    focusTravelClass?: string,
    overrideDate?: string,
    options?: { forceRefresh?: boolean },
  ) => Promise<void>;
  /** Clears all alternate-path state. */
  reset: () => void;
  /** Imperatively display a precomputed result for a given train. */
  showResult: (args: {
    trainNumber: string;
    trainName?: string | null;
    avlClasses?: string[];
    result: AlternatePathsResponse;
    from?: string;
    to?: string;
    date?: string;
  }) => void;
  /** Force-refresh current train tickets (bypasses cache and updates cache). */
  refresh: () => Promise<void>;
  /** Retry the last train search with default caching after credit unlock. */
  retryLast: () => Promise<void>;
  /** Set when the server paywalls a scan (HTTP 402); render the paywall. */
  needsPayment: ExhaustionInfo | null;
  /** Dismiss the paywall signal (e.g. after credits are added). */
  clearPayment: () => void;
  /** Imperatively set the result/train (used for headless screenshot injection). */
  setAltResult: (r: AlternatePathsResponse | null) => void;
  setAltForTrain: (n: string | null) => void;
  setAltTrainName: (n: string | null) => void;
}

/**
 * Shared alternate-paths engine. Owns alt-path state and the SSE streaming
 * `findAlternates` call. `journeyDate`/from/to are derived from the train arg +
 * the 3rd date arg, so the hook needs no page-level state.
 *
 * Behaviour is identical to the original inline `findAlternates` in page.tsx,
 * including all analytics events and the ticket metadata payload.
 */
export function useAlternatePaths(
  options: UseAlternatePathsOptions = {},
): UseAlternatePathsResult {
  const acOnly = options.acOnly ?? false;
  const selectedClasses = options.selectedClasses;

  const [altForTrain, setAltForTrain] = useState<string | null>(null);
  const [altTrainName, setAltTrainName] = useState<string | null>(null);
  const [altAvlClasses, setAltAvlClasses] = useState<string[] | undefined>();
  const [altLoading, setAltLoading] = useState(false);
  const [altResult, setAltResult] = useState<AlternatePathsResponse | null>(
    null,
  );
  const [altError, setAltError] = useState<string | null>(null);
  const [altProgress, setAltProgress] = useState<AlternatePathProgressEvent[]>(
    [],
  );
  const [needsPayment, setNeedsPayment] = useState<ExhaustionInfo | null>(null);

  const clearPayment = useCallback(() => setNeedsPayment(null), []);
  const requestRef = useRef<AbortController | null>(null);
  const activeParamsRef = useRef<{
    trainNumber: string;
    trainName?: string | null;
    from: string;
    to: string;
    date: string;
    trainStartDate?: string;
    avlClasses?: string[];
    focusTravelClass?: string;
  } | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  const findAlternates = useCallback(
    async (
      t: TrainListItem,
      focusTravelClass?: string,
      overrideDate?: string,
      options?: { forceRefresh?: boolean },
    ) => {
      const targetDate = overrideDate;
      if (!targetDate) return;
      /** Alternate-path probes use this train’s run endpoints (e.g. NDLS → CSMT), not only the user’s search pair. */
      const fromCode = (t.fromStnCode ?? "").trim().toUpperCase();
      const toCode = (t.toStnCode ?? "").trim().toUpperCase();
      if (!fromCode || !toCode) return;
      activeParamsRef.current = {
        trainNumber: t.trainNumber,
        trainName: t.trainName,
        from: fromCode,
        to: toCode,
        date: targetDate,
        trainStartDate: t.trainStartDate,
        avlClasses: t.avlClasses,
        focusTravelClass,
      };
      requestRef.current?.abort();
      const controller = new AbortController();
      requestRef.current = controller;

      const fc = focusTravelClass?.trim().toUpperCase();
      const isAcClass = (c: string) =>
        !["SL", "2S", "GN", "FC"].includes(c.toUpperCase());
      let baseClasses =
        t.avlClasses && t.avlClasses.length > 0 ? t.avlClasses : undefined;
      if (selectedClasses && selectedClasses.length > 0) {
        const selSet = new Set(selectedClasses.map((c) => c.toUpperCase()));
        baseClasses = baseClasses
          ? baseClasses.filter((c) => selSet.has(c.toUpperCase()))
          : selectedClasses;
      } else if (acOnly && baseClasses) {
        baseClasses = baseClasses.filter(isAcClass);
      }

      const avlClassesForRequest = fc && fc.length > 0 ? [fc] : baseClasses;

      setAltForTrain(t.trainNumber);
      setAltTrainName(t.trainName?.trim() ? t.trainName.trim() : null);
      setAltAvlClasses(avlClassesForRequest);
      setAltLoading(true);
      setAltError(null);
      setAltResult(null);
      setAltProgress([]);

      trackAnalyticsEvent({
        name: "alternate_paths_popup_viewed",
        properties: {
          train_number: t.trainNumber,
          from_code: fromCode,
          to_code: toCode,
          journey_date: targetDate,
          trainStartDate: t.trainStartDate,
        },
      });

      const searchRequestId = newSearchRequestId();
      const body = JSON.stringify({
        trainNumber: t.trainNumber,
        from: fromCode,
        to: toCode,
        date: targetDate,
        quota: "GN",
        searchRequestId,
        forceRefresh: Boolean(options?.forceRefresh),
        ...(avlClassesForRequest && avlClassesForRequest.length > 0
          ? { avlClasses: avlClassesForRequest }
          : {}),
      });

      try {
        const resp = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/booking-v2/alternate-paths/stream`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Search-Request-Id": searchRequestId,
              ...(await authHeaders()),
            },
            credentials: creditsFetchCredentials(),
            body,
            signal: controller.signal,
          },
        );

        try {
          await throwIfExhaustedResponse(resp);
        } catch (err) {
          if (err instanceof ExhaustedError) {
            setNeedsPayment(err.info);
            setAltForTrain(null);
            setAltTrainName(null);
            setAltError(null);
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
          setAltError(msg);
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
                event?: AlternatePathProgressEvent;
                data?: AlternatePathsResponse;
                cached?: boolean;
                message?: string;
              };
              if (msg.type === "progress" && msg.event) {
                const ev = msg.event;
                setAltProgress((prev) => {
                  const last = prev[prev.length - 1];
                  if (
                    last &&
                    last.type === ev.type &&
                    "from" in last &&
                    "from" in ev &&
                    "to" in last &&
                    "to" in ev &&
                    last.from === ev.from &&
                    last.to === ev.to
                  ) {
                    return prev;
                  }
                  return [...prev, ev];
                });
              } else if (msg.type === "result" && msg.data) {
                console.info(
                  `[alt-paths] ${msg.cached ? "cache HIT" : "computed"} ${t.trainNumber} ${fromCode}→${toCode} ${targetDate} classes=${avlClassesForRequest?.join(",") ?? "ALL"}`,
                );
                setAltResult(msg.data);
                notifySearchCreditsUpdated();
                // Attach the available tickets/segments shown in the popup.
                const tickets = (msg.data.legs ?? []).map((leg) => ({
                  from: leg.from,
                  to: leg.to,
                  kind: leg.segmentKind,
                  travel_class: leg.travelClass,
                  availability:
                    leg.availabilityDisplayName ?? leg.availablityStatus,
                  fare: leg.fare,
                }));
                trackAnalyticsEvent({
                  name: "alternate_paths_popup_loaded",
                  properties: {
                    train_number: t.trainNumber,
                    from_code: fromCode,
                    to_code: toCode,
                    journey_date: targetDate,
                    success: true,
                    trainStartDate: t.trainStartDate,
                    is_complete: msg.data.isComplete,
                    leg_count: msg.data.legCount,
                    total_fare: msg.data.totalFare,
                    tickets,
                  },
                });
              } else if (msg.type === "error") {
                setAltError(msg.message ?? "Unknown error");
                trackAnalyticsEvent({
                  name: "alternate_paths_popup_loaded",
                  properties: {
                    train_number: t.trainNumber,
                    from_code: fromCode,
                    to_code: toCode,
                    journey_date: targetDate,
                    success: false,
                    trainStartDate: t.trainStartDate,
                  },
                });
              }
            } catch {
              /* malformed line — skip */
            }
          }
        }
      } catch (e: unknown) {
        if (controller.signal.aborted) return;
        const msg = e instanceof Error ? e.message : "Request failed";
        setAltError(msg);
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
          setAltLoading(false);
        }
      }
    },
    [acOnly, selectedClasses],
  );

  const reset = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    activeParamsRef.current = null;
    setAltLoading(false);
    setAltResult(null);
    setAltError(null);
    setAltForTrain(null);
    setAltTrainName(null);
    setAltAvlClasses(undefined);
    setNeedsPayment(null);
  }, []);

  const showResult = useCallback(
    (args: {
      trainNumber: string;
      trainName?: string | null;
      avlClasses?: string[];
      result: AlternatePathsResponse;
      from?: string;
      to?: string;
      date?: string;
    }) => {
      requestRef.current?.abort();
      requestRef.current = null;
      const fromCode =
        args.from?.trim().toUpperCase() ||
        args.result.legs?.[0]?.from ||
        args.result.stationCodesOnRoute?.[0];
      const toCode =
        args.to?.trim().toUpperCase() ||
        args.result.legs?.[args.result.legs.length - 1]?.to ||
        args.result.stationCodesOnRoute?.[
          args.result.stationCodesOnRoute.length - 1
        ];
      const targetDate = args.date || args.result.trainStartDate;
      if (fromCode && toCode && targetDate) {
        activeParamsRef.current = {
          trainNumber: args.trainNumber,
          trainName: args.trainName,
          from: fromCode,
          to: toCode,
          date: targetDate,
          trainStartDate: args.result.trainStartDate,
          avlClasses: args.avlClasses,
        };
      }
      setAltLoading(false);
      setAltForTrain(args.trainNumber);
      setAltTrainName(args.trainName?.trim() || null);
      setAltAvlClasses(args.avlClasses);
      setAltResult(args.result);
      setAltError(null);
      setAltProgress([]);
    },
    [],
  );

  const rerunLast = useCallback(
    async (forceRefresh: boolean) => {
      const current = activeParamsRef.current;
      if (!current) return;
      const mockTrain: TrainListItem = {
        trainNumber: current.trainNumber,
        trainName: current.trainName ?? "",
        fromStnCode: current.from,
        toStnCode: current.to,
        trainStartDate: current.trainStartDate,
        avlClasses: current.avlClasses,
      };
      await findAlternates(mockTrain, current.focusTravelClass, current.date, {
        forceRefresh,
      });
    },
    [findAlternates],
  );

  const refresh = useCallback(() => rerunLast(true), [rerunLast]);
  const retryLast = useCallback(() => rerunLast(false), [rerunLast]);

  return {
    altForTrain,
    altTrainName,
    altAvlClasses,
    altLoading,
    altResult,
    altError,
    altProgress,
    findAlternates,
    reset,
    showResult,
    refresh,
    retryLast,
    setAltResult,
    setAltForTrain,
    setAltTrainName,
    needsPayment,
    clearPayment,
  };
}
