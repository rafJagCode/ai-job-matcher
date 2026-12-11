import type { SalaryPeriod, UnifiedOffer, UnifiedSalary } from "./types";

/** Fixed PLN conversion rates for salary filtering and sorting only. */
export const APPROX_FX_TO_PLN: Record<string, number> = {
  PLN: 1,
  EUR: 4.3,
  USD: 4.0,
  GBP: 5.0,
  CHF: 4.5,
};

/** Converts amounts in each supported pay period to monthly amounts. */
export const SALARY_PERIOD_TO_MONTH_MULTIPLIER: Record<SalaryPeriod, number> = {
  HOUR: 168,
  DAY: 21,
  MONTH: 1,
  YEAR: 1 / 12,
};

/** Approximates net or B2B-equivalent pay from a gross amount. */
export const GROSS_TO_NET_APPROX_FACTOR = 0.78;

export type NormalizedMonthlySalaryRange = {
  min: number | null;
  max: number | null;
  currency: "PLN";
};

/**
 * Converts each known bound to monthly PLN using the fixed FX rate for the
 * uppercased currency code, the period multiplier, and the tax factor. Uses
 * 0.78 for GROSS and 1 for NET or UNKNOWN. Preserves null bounds and zero
 * amounts. Returns null when both bounds are missing or the currency is
 * unsupported. Reserve the unrounded result for filtering and sorting. AI
 * analysis uses the original salary data.
 */
export function normalizeSalaryEntryToMonthlyPln(salary: UnifiedSalary): {
  min: number | null;
  max: number | null;
} | null {
  void salary;
  throw new Error("Not implemented");
}

/**
 * Returns the lowest known normalized minimum and the highest known normalized
 * maximum across usable entries, with null for either missing bound. When
 * salaries is empty, uses salaryMonthlyMin, salaryMonthlyMax, and salaryCurrency
 * as an already-monthly entry with UNKNOWN tax. Returns null when neither bound
 * can be normalized.
 */
export function getOfferMonthlyPlnRange(
  offer: UnifiedOffer,
): NormalizedMonthlySalaryRange | null {
  void offer;
  throw new Error("Not implemented");
}

/**
 * Formats the original amounts with English number grouping and up to two
 * decimal places, followed by the original currency and pay period. Uses an en
 * dash for a range, one amount for equal bounds, and "From" or "Up to" for a
 * single bound. Returns "Not specified" when both bounds are missing.
 */
export function formatSalaryEntry(salary: UnifiedSalary): string {
  void salary;
  throw new Error("Not implemented");
}

/**
 * Formats the first entry with at least one stated bound in offer order. If no
 * entry has an amount, formats the legacy monthly bounds, omitting the currency
 * when it is missing. Returns "Not specified" when no amount is available.
 */
export function formatOfferSalary(offer: UnifiedOffer): string {
  void offer;
  throw new Error("Not implemented");
}
