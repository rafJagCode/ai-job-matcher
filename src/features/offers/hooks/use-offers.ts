"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type {
  AiMode,
  OfferAnalysis,
  OfferDecision,
} from "@/features/analysis/types";
import {
  computeAnalyticsStats,
  type AnalyticsStats,
} from "@/features/analytics/stats";
import {
  filterOffers,
  getOfferKey,
  paginateOffers,
  sortOffers,
  type AvailableFilterOptions,
} from "../filtering";
import { OfferFiltersSchema } from "../schemas";
import type {
  OfferFilters,
  OfferKey,
  OfferSortField,
  SortDirection,
  UnifiedOffer,
} from "../types";

export type UseOffersParams = {
  mode: AiMode;
  filters: OfferFilters;
  sortBy: OfferSortField;
  sortDir: SortDirection;
  page: number;
  pageSize: number;
  selectedOfferKey: OfferKey | null;
  analysesByKey: Record<string, OfferAnalysis>;
  decisionsByKey?: Record<string, OfferDecision>;
  queuedKeys: OfferKey[];
};

export type UseOffersResult = {
  items: UnifiedOffer[];
  offersByKey: Record<string, UnifiedOffer>;
  /** Keys from all filtered pages, for adding the entire result to the queue. */
  allFilteredKeys: OfferKey[];
  totalCount: number;
  page: number;
  pageSize: number;
  availableOptions: AvailableFilterOptions;
  stats: AnalyticsStats;
  selectedOffer: UnifiedOffer | null;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
  refetch: () => void;
};

type ServerOfferFilters = Omit<
  OfferFilters,
  "onlyAnalyzed" | "queueFilter" | "decisionFilter"
>;
type OffersResponse = Pick<UseOffersResult, "items" | "availableOptions">;

const defaultFilters = OfferFiltersSchema.parse({});
const emptyOffers: UnifiedOffer[] = [];
const emptyOptions: AvailableFilterOptions = { locations: [], skills: [] };

function offersQueryOptions(mode: AiMode, filters?: ServerOfferFilters) {
  const searchParams = new URLSearchParams({ all: "true", mode });
  for (const [name, value] of Object.entries(filters ?? {})) {
    if (Array.isArray(value)) {
      for (const item of value) searchParams.append(name, item);
    } else if (value !== null && value !== "" && value !== false) {
      searchParams.set(name, String(value));
    }
  }

  const isLookup = searchParams.size === 2;
  return queryOptions({
    queryKey: isLookup ? ["offers", "lookup", mode] : ["offers", mode, filters],
    staleTime: isLookup ? 60_000 : 0,
    queryFn: async ({ signal }): Promise<OffersResponse> => {
      const response = await fetch(`/api/offers?${searchParams}`, { signal });
      if (!response.ok) {
        throw new Error(`Could not load offers (HTTP ${response.status}).`);
      }
      return response.json();
    },
  });
}

export function useOffersLookup(mode: AiMode) {
  const { data, isLoading } = useQuery(offersQueryOptions(mode));
  const offers = data?.items ?? emptyOffers;
  const offersByKey = useMemo(
    () =>
      Object.fromEntries(offers.map((offer) => [getOfferKey(offer), offer])),
    [offers],
  );
  return { offersByKey, isLoadingOffers: isLoading };
}

/**
 * Exposes the TanStack Query fetch state and offer results for the supplied
 * filters, sorting, and page. Totals and analytics cover the full filtered set.
 */
export function useOffers(params: UseOffersParams): UseOffersResult {
  const { onlyAnalyzed, queueFilter, decisionFilter, ...serverFilters } =
    params.filters;
  const {
    mode,
    sortBy,
    sortDir,
    analysesByKey,
    decisionsByKey,
    queuedKeys,
    page,
    pageSize,
    selectedOfferKey,
  } = params;
  const query = useQuery({
    ...offersQueryOptions(mode, serverFilters),
    placeholderData: (previousData, previousQuery) => {
      const [, scope, lookupMode] = previousQuery?.queryKey ?? [];
      const previousMode = scope === "lookup" ? lookupMode : scope;
      return previousMode === mode ? previousData : undefined;
    },
  });

  const offers = query.data?.items ?? emptyOffers;
  const { offersByKey } = useOffersLookup(mode);
  const { sorted, stats, allFilteredKeys } = useMemo(() => {
    const filtered = filterOffers(
      offers,
      { ...defaultFilters, onlyAnalyzed, queueFilter, decisionFilter },
      { analysesByKey, decisionsByKey, queuedKeys: new Set(queuedKeys) },
    );
    const sorted = sortOffers(
      filtered,
      sortBy,
      sortDir,
      analysesByKey,
      decisionsByKey,
    );
    return {
      sorted,
      stats: computeAnalyticsStats(sorted, analysesByKey),
      allFilteredKeys: sorted.map(getOfferKey),
    };
  }, [
    offers,
    onlyAnalyzed,
    queueFilter,
    decisionFilter,
    analysesByKey,
    decisionsByKey,
    queuedKeys,
    sortBy,
    sortDir,
  ]);

  const paginated = useMemo(
    () => paginateOffers(sorted, page, pageSize),
    [sorted, page, pageSize],
  );

  return {
    ...paginated,
    offersByKey,
    allFilteredKeys,
    availableOptions: query.data?.availableOptions ?? emptyOptions,
    stats,
    selectedOffer: selectedOfferKey
      ? (offersByKey[selectedOfferKey] ??
        offers.find((offer) => getOfferKey(offer) === selectedOfferKey) ??
        null)
      : null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error?.message ?? null,
    refetch: () => void query.refetch(),
  };
}
