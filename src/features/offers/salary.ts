import { formatSalaryAmount, salaryPeriods } from "./components/offer-display";
import type {
  EmploymentType,
  SalaryPeriod,
  UnifiedOffer,
  UnifiedSalary,
} from "./types";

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

const contractLabels: Record<EmploymentType, string> = {
  B2B: "B2B",
  EMPLOYMENT: "Employment contract",
  MANDATE: "Mandate contract",
  SPECIFIC_TASK: "Specific-task contract",
  INTERNSHIP: "Internship",
  OTHER: "Other",
};

const notSpecified = "Not specified";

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
  const { min, max, currency, period, taxType } = salary;
  const exchangeRate = APPROX_FX_TO_PLN[currency.toUpperCase()];
  if (exchangeRate === undefined || (min === null && max === null)) {
    return null;
  }

  const taxFactor = taxType === "GROSS" ? GROSS_TO_NET_APPROX_FACTOR : 1;
  const multiplier =
    SALARY_PERIOD_TO_MONTH_MULTIPLIER[period] * exchangeRate * taxFactor;

  return {
    min: min === null ? null : min * multiplier,
    max: max === null ? null : max * multiplier,
  };
}

/**
 * Returns the lowest known normalized minimum and the highest known normalized
 * maximum across usable entries, with null for either missing bound. If no entry
 * can be normalized, uses the legacy monthly salary fields with UNKNOWN tax.
 */
export function getOfferMonthlyPlnRange(
  offer: UnifiedOffer,
): NormalizedMonthlySalaryRange | null {
  let min: number | null = null;
  let max: number | null = null;

  for (const salary of offer.salaries) {
    const range = normalizeSalaryEntryToMonthlyPln(salary);
    if (range === null) continue;

    if (range.min !== null && (min === null || range.min < min)) {
      min = range.min;
    }
    if (range.max !== null && (max === null || range.max > max)) {
      max = range.max;
    }
  }

  if (min !== null || max !== null) return { min, max, currency: "PLN" };
  if (offer.salaryCurrency === null) return null;

  const legacyRange = normalizeSalaryEntryToMonthlyPln({
    min: offer.salaryMonthlyMin,
    max: offer.salaryMonthlyMax,
    currency: offer.salaryCurrency,
    period: "MONTH",
    employmentType: null,
    taxType: "UNKNOWN",
  });
  return legacyRange === null ? null : { ...legacyRange, currency: "PLN" };
}

/**
 * Formats the original amounts with English number grouping and up to two
 * decimal places, followed by the original currency and pay period. Uses an en
 * dash for a range, one amount for equal bounds, and "From" or "Up to" for a
 * single bound. Includes contract and tax details when known. Returns
 * "Not specified" when both bounds are missing.
 */
export function formatSalaryEntry(salary: UnifiedSalary): string {
  const amount = formatSalaryAmount(salary.min, salary.max);
  if (amount === null) return notSpecified;

  const details = [
    salary.employmentType && contractLabels[salary.employmentType],
    salary.taxType !== "UNKNOWN" && salary.taxType.toLowerCase(),
  ].filter(Boolean);
  const pay = `${amount} ${salary.currency} ${salaryPeriods[salary.period]}`;

  return details.length > 0 ? `${pay} (${details.join(", ")})` : pay;
}

/**
 * Formats the first entry with at least one stated bound in offer order. If no
 * entry has an amount, formats the legacy monthly bounds, omitting the currency
 * when it is missing. Returns "Not specified" when no amount is available.
 */
export function formatOfferSalary(offer: UnifiedOffer): string {
  const salary = offer.salaries.find(
    ({ min, max }) => min !== null || max !== null,
  );
  if (salary) return formatSalaryEntry(salary);

  const amount = formatSalaryAmount(
    offer.salaryMonthlyMin,
    offer.salaryMonthlyMax,
  );
  if (amount === null) return notSpecified;

  return [amount, offer.salaryCurrency, salaryPeriods.MONTH]
    .filter(Boolean)
    .join(" ");
}
