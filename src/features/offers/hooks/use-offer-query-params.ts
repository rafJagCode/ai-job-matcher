"use client";

import {
  createParser,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { DecisionFilterSchema } from "@/features/analysis/schemas";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import {
  EmploymentTypeSchema,
  ExperienceLevelSchema,
  JobSourceSchema,
  OfferQuerySchema,
  OfferSortFieldSchema,
  QueueFilterSchema,
  SortDirectionSchema,
  WorkModeSchema,
} from "../schemas";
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
  setPage: (page: number, history?: "push" | "replace") => void;
  setSelectedOfferKey: (key: OfferKey | null) => void;
  resetFilters: () => void;
};

function parseNumber(isValid: (value: number) => boolean) {
  return createParser({
    parse: (value) => {
      const number = Number(value);
      return value.trim() && isValid(number) ? number : null;
    },
    serialize: String,
  });
}

const salaryParser = parseNumber(
  (value) => OfferQuerySchema.shape.salaryMin.safeParse(value).success,
);
const nonEmptyStringParser = createParser({
  parse: (value) => (value.trim() ? value : null),
  serialize: String,
});

const filterParsers = {
  search: parseAsString.withDefault(""),
  sources: parseAsArrayOf(
    parseAsStringLiteral(JobSourceSchema.options),
  ).withDefault([]),
  workModes: parseAsArrayOf(
    parseAsStringLiteral(WorkModeSchema.options),
  ).withDefault([]),
  experienceLevels: parseAsArrayOf(
    parseAsStringLiteral(ExperienceLevelSchema.options),
  ).withDefault([]),
  employmentTypes: parseAsArrayOf(
    parseAsStringLiteral(EmploymentTypeSchema.options),
  ).withDefault([]),
  skills: parseAsArrayOf(nonEmptyStringParser).withDefault([]),
  locations: parseAsArrayOf(nonEmptyStringParser).withDefault([]),
  salaryMin: salaryParser,
  salaryMax: salaryParser,
  onlyWithSalary: parseAsBoolean.withDefault(false),
  onlyAnalyzed: parseAsBoolean.withDefault(false),
  queueFilter: parseAsStringLiteral(QueueFilterSchema.options).withDefault(
    "all",
  ),
  decisionFilter: parseAsStringLiteral(
    DecisionFilterSchema.options,
  ).withDefault("all"),
};

const queryParsers = {
  ...filterParsers,
  sortBy: parseAsStringLiteral(OfferSortFieldSchema.options).withDefault(
    "publishedAt",
  ),
  sortDir: parseAsStringLiteral(SortDirectionSchema.options).withDefault(
    "desc",
  ),
  page: parseNumber(
    (value) => OfferQuerySchema.shape.page.safeParse(value).success,
  ).withDefault(1),
  pageSize: parseNumber(
    (value) => OfferQuerySchema.shape.pageSize.safeParse(value).success,
  ).withDefault(DEFAULT_PAGE_SIZE),
  offer: createParser<OfferKey>({
    parse: (value) => {
      const separator = value.indexOf(":");
      if (separator < 0 || separator === value.length - 1) return null;

      const source = JobSourceSchema.safeParse(value.slice(0, separator));
      return source.success
        ? `${source.data}:${value.slice(separator + 1)}`
        : null;
    },
    serialize: String,
  }),
};

const clearedFilters = Object.fromEntries(
  Object.keys(filterParsers).map((key) => [key, null]),
);

/** Uses nuqs to read and update offer state in the URL, including drawer selection. */
export function useOfferQueryParams(): UseOfferQueryParamsResult {
  const [{ sortBy, sortDir, page, pageSize, offer, ...filters }, setQuery] =
    useQueryStates(queryParsers, { shallow: true, history: "push" });

  return {
    filters,
    sortBy,
    sortDir,
    page,
    pageSize,
    selectedOfferKey: offer,
    setFilters: (next) => {
      const { search, ...nextFilters } = next;
      const filterKeys = Object.keys(
        nextFilters,
      ) as (keyof typeof nextFilters)[];
      const changedNonSearchFilter = filterKeys.some((key) => {
        const previous = filters[key];
        const value = nextFilters[key];
        return Array.isArray(previous) && Array.isArray(value)
          ? previous.length !== value.length ||
              value.some((entry, index) => entry !== previous[index])
          : previous !== value;
      });

      if (changedNonSearchFilter) {
        void setQuery({ ...next, page: 1 });
      } else if (search !== filters.search) {
        void setQuery({ search, page: 1 }, { history: "replace" });
      }
    },
    setSort: (sortBy, sortDir) => void setQuery({ sortBy, sortDir, page: 1 }),
    setPage: (nextPage, history = "push") => {
      if (nextPage !== page) void setQuery({ page: nextPage }, { history });
    },
    setSelectedOfferKey: (key) => {
      if (key !== offer) void setQuery({ offer: key });
    },
    resetFilters: () => void setQuery({ ...clearedFilters, page: 1 }),
  };
}
