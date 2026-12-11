"use client";

import type { OfferAnalysis } from "@/features/analysis/types";
import type { AnalyticsStats } from "@/features/analytics/stats";
import type { AvailableFilterOptions } from "../filtering";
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

/**
 * Exposes the TanStack Query fetch state and offer results for the supplied
 * filters, sorting, and page. Totals and analytics cover the full filtered set.
 */
export function useOffers(params: UseOffersParams): UseOffersResult {
  void params;
  throw new Error("Not implemented");
}
