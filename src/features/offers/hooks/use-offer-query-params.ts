"use client";

import type {
  OfferFilters,
  OfferKey,
  OfferSortField,
  SortDirection,
} from "../types";

export type OfferQueryParamsState = {
  filters: OfferFilters;
  sortBy: OfferSortField;
  sortDir: SortDirection;
  page: number;
  pageSize: number;
  selectedOfferKey: OfferKey | null;
};

export type UseOfferQueryParamsResult = OfferQueryParamsState & {
  setFilters: (next: OfferFilters) => void;
  setSort: (sortBy: OfferSortField, sortDir: SortDirection) => void;
  setPage: (page: number) => void;
  setSelectedOfferKey: (key: OfferKey | null) => void;
  resetFilters: () => void;
};

/** Uses nuqs to read and update offer state in the URL, including drawer selection. */
export function useOfferQueryParams(): UseOfferQueryParamsResult {
  throw new Error("Not implemented");
}
