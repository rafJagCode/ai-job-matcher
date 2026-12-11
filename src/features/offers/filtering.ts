import type { OfferAnalysis } from "@/features/analysis/types";
import type {
  OfferFilters,
  OfferKey,
  OfferSortField,
  PaginatedOffersResponse,
  SortDirection,
  UnifiedOffer,
} from "./types";

export type OfferFilterContext = {
  analysesByKey?: Record<string, OfferAnalysis>;
  queuedKeys?: Set<string>;
};

export type AvailableFilterOptions = {
  locations: string[];
  skills: string[];
};

/** Returns the composite key in `source:externalId` form. */
export function getOfferKey(
  offer: Pick<UnifiedOffer, "source" | "externalId">,
): OfferKey {
  void offer;
  throw new Error("Not implemented");
}

/**
 * Collects distinct location strings and skill names, preserving their source
 * spelling and sorting each list alphabetically in English. Empty input yields
 * two empty lists.
 */
export function extractFilterOptions(
  offers: UnifiedOffer[],
): AvailableFilterOptions {
  void offers;
  throw new Error("Not implemented");
}

/**
 * Applies deterministic filters without mutating offers or changing their input
 * order. Trims search and matches a case-insensitive substring in the title,
 * company, or skill names. Empty search and option lists are inactive. Active
 * filters combine with AND, and any selected option can match within a list.
 * Salary limits are inclusive and exclude a range only when a known normalized
 * bound proves it falls outside the requested interval.
 *
 * Missing or unknown values alone do not exclude an offer. Explicitly enabling
 * onlyWithSalary requires a stated salary bound. Enabling onlyAnalyzed or
 * onlyInQueue requires the composite key in the corresponding context lookup.
 * A missing lookup is treated as empty.
 */
export function filterOffers(
  offers: UnifiedOffer[],
  filters: OfferFilters,
  context?: OfferFilterContext,
): UnifiedOffer[] {
  void offers;
  void filters;
  void context;
  throw new Error("Not implemented");
}

/**
 * Returns a sorted copy and preserves input order for ties. Compares titles and
 * companies alphabetically in English, publication dates chronologically, and
 * scores numerically using the composite offer key. Sorts salary by the
 * normalized monthly PLN maximum, falling back to the minimum. Missing or
 * unknown values for the active field always sort last in either direction.
 */
export function sortOffers(
  offers: UnifiedOffer[],
  sortBy: OfferSortField,
  sortDir: SortDirection,
  analysesByKey?: Record<string, OfferAnalysis>,
): UnifiedOffer[] {
  void offers;
  void sortBy;
  void sortDir;
  void analysesByKey;
  throw new Error("Not implemented");
}

/**
 * Slices offers in their current order using a one-based positive integer page
 * and a positive integer page size. Returns the requested page and page size
 * with the full pre-pagination count. Empty input or a page beyond the end
 * yields an empty items array.
 */
export function paginateOffers(
  offers: UnifiedOffer[],
  page: number,
  pageSize: number,
): PaginatedOffersResponse {
  void offers;
  void page;
  void pageSize;
  throw new Error("Not implemented");
}
