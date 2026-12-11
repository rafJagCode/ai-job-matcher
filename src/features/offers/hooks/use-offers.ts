"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { OfferAnalysis } from "@/features/analysis/types";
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
  filters: OfferFilters;
  sortBy: OfferSortField;
  sortDir: SortDirection;
  page: number;
  pageSize: number;
  analysesByKey: Record<string, OfferAnalysis>;
  queuedKeys: OfferKey[];
};

export type UseOffersResult = {
  items: UnifiedOffer[];
  /** Keys from all filtered pages, for adding the entire result to the queue. */
  allFilteredKeys: OfferKey[];
  totalCount: number;
  page: number;
  pageSize: number;
  availableOptions: AvailableFilterOptions;
  stats: AnalyticsStats;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
  refetch: () => void;
};

type ServerOfferFilters = Omit<OfferFilters, "onlyAnalyzed" | "onlyInQueue">;
type OffersResponse = Pick<UseOffersResult, "items" | "availableOptions">;

const defaultFilters = OfferFiltersSchema.parse({});
const emptyOffers: UnifiedOffer[] = [];
const emptyOptions: AvailableFilterOptions = { locations: [], skills: [] };

async function fetchOffers(
  filters: ServerOfferFilters,
  signal: AbortSignal,
): Promise<OffersResponse> {
  const searchParams = new URLSearchParams({ all: "true" });
  for (const [name, value] of Object.entries(filters)) {
    if (Array.isArray(value)) {
      for (const item of value) searchParams.append(name, item);
    } else if (value !== null && value !== "" && value !== false) {
      searchParams.set(name, String(value));
    }
  }

  const response = await fetch(`/api/offers?${searchParams}`, { signal });
  if (!response.ok) {
    throw new Error(`Could not load offers (HTTP ${response.status}).`);
  }
  return response.json();
}

/**
 * Exposes the TanStack Query fetch state and offer results for the supplied
 * filters, sorting, and page. Totals and analytics cover the full filtered set.
 */
export function useOffers(params: UseOffersParams): UseOffersResult {
  const {
    search,
    sources,
    workModes,
    experienceLevels,
    employmentTypes,
    skills,
    locations,
    salaryMin,
    salaryMax,
    onlyWithSalary,
    onlyAnalyzed,
    onlyInQueue,
  } = params.filters;
  const serverFilters: ServerOfferFilters = {
    search,
    sources,
    workModes,
    experienceLevels,
    employmentTypes,
    skills,
    locations,
    salaryMin,
    salaryMax,
    onlyWithSalary,
  };
  const { sortBy, sortDir, analysesByKey, queuedKeys, page, pageSize } = params;
  const query = useQuery({
    queryKey: ["offers", serverFilters] as const,
    queryFn: ({ queryKey: [, filters], signal }) =>
      fetchOffers(filters, signal),
    placeholderData: keepPreviousData,
  });

  const offers = query.data?.items ?? emptyOffers;
  const { sorted, stats, allFilteredKeys } = useMemo(() => {
    const filtered = filterOffers(
      offers,
      { ...defaultFilters, onlyAnalyzed, onlyInQueue },
      { analysesByKey, queuedKeys: new Set(queuedKeys) },
    );
    const sorted = sortOffers(filtered, sortBy, sortDir, analysesByKey);
    return {
      sorted,
      stats: computeAnalyticsStats(sorted, analysesByKey),
      allFilteredKeys: sorted.map(getOfferKey),
    };
  }, [
    offers,
    onlyAnalyzed,
    onlyInQueue,
    analysesByKey,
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
    allFilteredKeys,
    availableOptions: query.data?.availableOptions ?? emptyOptions,
    stats,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error?.message ?? null,
    refetch: () => void query.refetch(),
  };
}
