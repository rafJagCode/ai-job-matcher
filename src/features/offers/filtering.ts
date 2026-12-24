import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
import { getOfferMonthlyPlnRange } from "./salary";
import type {
  OfferFilters,
  OfferKey,
  OfferSortField,
  PaginatedOffersResponse,
  SortDirection,
  StoredOffer,
  UnifiedOffer,
} from "./types";

export type OfferFilterContext = {
  analysesByKey?: Record<string, OfferAnalysis>;
  decisionsByKey?: Record<string, OfferDecision>;
  queuedKeys?: Set<string>;
};

export type AvailableFilterOptions = {
  locations: string[];
  skills: string[];
};

const collator = new Intl.Collator("en");

/** Returns the composite key in `source:externalId` form. */
export function getOfferKey({
  source,
  externalId,
}: Pick<UnifiedOffer, "source" | "externalId">): OfferKey {
  return `${source}:${externalId}`;
}

/**
 * Collects distinct location strings and skill names, preserving their source
 * spelling and sorting each list alphabetically in English. Empty input yields
 * two empty lists.
 */
export function extractFilterOptions(
  offers: UnifiedOffer[],
): AvailableFilterOptions {
  const locations = new Set(offers.flatMap((offer) => offer.locations));
  const skills = new Set(
    offers.flatMap((offer) => offer.skills.map((skill) => skill.name)),
  );

  return {
    locations: [...locations].sort(collator.compare),
    skills: [...skills].sort(collator.compare),
  };
}

function matchesSelection<T>(values: T[], selected: T[]): boolean {
  return (
    selected.length === 0 ||
    values.length === 0 ||
    values.some((value) => selected.includes(value))
  );
}

function matchesSalary(offer: UnifiedOffer, filters: OfferFilters): boolean {
  const { salaryMin, salaryMax, onlyWithSalary } = filters;
  if (salaryMin === null && salaryMax === null) {
    return (
      !onlyWithSalary ||
      offer.salaryMonthlyMin !== null ||
      offer.salaryMonthlyMax !== null ||
      offer.salaries.some(({ min, max }) => min !== null || max !== null)
    );
  }

  const range = getOfferMonthlyPlnRange(offer);
  if (range === null) return !onlyWithSalary;

  return (
    (salaryMin === null || range.max === null || range.max >= salaryMin) &&
    (salaryMax === null || range.min === null || range.min <= salaryMax)
  );
}

/**
 * Applies deterministic filters without mutating offers or changing their input
 * order. Trims search and matches a case-insensitive substring in the title,
 * company, or skill names. Digits-only searches also match an exact database ID.
 * Empty search and option lists are inactive. Active filters combine with AND,
 * and any selected option can match within a list.
 * Salary limits are inclusive and exclude a range only when a known normalized
 * bound proves it falls outside the requested interval.
 *
 * Missing or unknown values alone do not exclude an offer. Enabling
 * onlyWithSalary requires a stated bound, and an active salary limit additionally
 * requires that the pay can be normalized. Analysis, screening, and queue
 * filters use composite keys. Missing decisions are treated as unscreened.
 */
export function filterOffers<T extends StoredOffer>(
  offers: T[],
  filters: OfferFilters,
  context?: OfferFilterContext,
): T[] {
  const search = filters.search.trim().toLowerCase();
  const isNumericSearch = /^\d+$/.test(search);

  return offers.filter((offer) => {
    const skills = offer.skills.map((skill) => skill.name);
    if (search) {
      const matchesText = [offer.title, offer.company, ...skills].some(
        (value) => value.toLowerCase().includes(search),
      );
      const matchesDbId =
        isNumericSearch && offer.dbId != null && String(offer.dbId) === search;
      if (!matchesText && !matchesDbId) return false;
    }

    const workModes = offer.workMode === "unknown" ? [] : [offer.workMode];
    if (
      !matchesSelection([offer.source], filters.sources) ||
      !matchesSelection(workModes, filters.workModes) ||
      !matchesSelection(offer.experienceLevels, filters.experienceLevels) ||
      !matchesSelection(offer.employmentTypes, filters.employmentTypes) ||
      !matchesSelection(offer.locations, filters.locations) ||
      !matchesSelection(skills, filters.skills) ||
      !matchesSalary(offer, filters)
    ) {
      return false;
    }

    const key = getOfferKey(offer);
    if (filters.onlyAnalyzed && context?.analysesByKey?.[key] == null) {
      return false;
    }

    const decision = context?.decisionsByKey?.[key];
    if (
      (filters.decisionFilter === "passed" && decision?.decision !== "pass") ||
      (filters.decisionFilter === "rejected" &&
        decision?.decision !== "reject") ||
      (filters.decisionFilter === "unscreened" && decision)
    ) {
      return false;
    }

    if (filters.queueFilter === "all") return true;

    const isQueued = context?.queuedKeys?.has(key) ?? false;
    return filters.queueFilter === "added" ? isQueued : !isQueued;
  });
}

function getSortValue(
  offer: UnifiedOffer,
  sortBy: OfferSortField,
  analysesByKey?: Record<string, OfferAnalysis>,
  decisionsByKey?: Record<string, OfferDecision>,
): string | number | null {
  switch (sortBy) {
    case "salary": {
      const range = getOfferMonthlyPlnRange(offer);
      return range?.max ?? range?.min ?? null;
    }
    case "matchScore":
      return analysesByKey?.[getOfferKey(offer)]?.result.matchScore ?? null;
    case "screeningScore":
      return decisionsByKey?.[getOfferKey(offer)]?.probability ?? null;
    case "publishedAt": {
      const timestamp = Date.parse(offer.publishedAt ?? "");
      return Number.isNaN(timestamp) ? null : timestamp;
    }
    case "title":
    case "company":
      return offer[sortBy]?.trim() || null;
  }
}

/**
 * Returns a sorted copy and preserves input order for ties. Compares titles and
 * companies alphabetically in English, publication dates chronologically, and
 * scores numerically using the composite offer key. Sorts salary by the
 * normalized monthly PLN maximum, falling back to the minimum. Missing or
 * unknown values for the active field always sort last in either direction.
 */
export function sortOffers<T extends StoredOffer>(
  offers: T[],
  sortBy: OfferSortField,
  sortDir: SortDirection,
  analysesByKey?: Record<string, OfferAnalysis>,
  decisionsByKey?: Record<string, OfferDecision>,
): T[] {
  return offers
    .map((offer) => ({
      offer,
      value: getSortValue(offer, sortBy, analysesByKey, decisionsByKey),
    }))
    .sort(({ value: left }, { value: right }) => {
      if (left === null) return right === null ? 0 : 1;
      if (right === null) return -1;

      const comparison =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : collator.compare(String(left), String(right));

      return sortDir === "asc" ? comparison : -comparison;
    })
    .map(({ offer }) => offer);
}

/**
 * Slices offers in their current order using a one-based positive integer page
 * and a positive integer page size. Returns the requested page and page size
 * with the full pre-pagination count. Empty input or a page beyond the end
 * yields an empty items array.
 */
export function paginateOffers(
  offers: StoredOffer[],
  page: number,
  pageSize: number,
): PaginatedOffersResponse {
  const totalCount = offers.length;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1
  ) {
    return { items: [], totalCount, page, pageSize };
  }

  const start = (page - 1) * pageSize;
  return {
    items: offers.slice(start, start + pageSize),
    totalCount,
    page,
    pageSize,
  };
}
