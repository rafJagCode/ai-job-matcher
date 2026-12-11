import type {
  JobSource,
  OfferKey,
  SalaryPeriod,
  UnifiedOffer,
  WorkMode,
} from "../types";

export const sourceNames: Record<JobSource, string> = {
  justjoin: "Just Join IT",
  solidjobs: "SolidJobs",
  theprotocol: "theprotocol.it",
};

export const workModeLabels: Record<WorkMode, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
  unknown: "Unknown",
};

export const salaryPeriods: Record<SalaryPeriod, string> = {
  HOUR: "per hour",
  DAY: "per day",
  MONTH: "per month",
  YEAR: "per year",
};

const salaryNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function getOfferKey({ source, externalId }: UnifiedOffer): OfferKey {
  return `${source}:${externalId}`;
}

export function formatSalaryAmount(min: number | null, max: number | null) {
  if (min === null) {
    return max === null ? null : `Up to ${salaryNumber.format(max)}`;
  }

  const minimum = salaryNumber.format(min);
  if (max === null) return `From ${minimum}`;
  return min === max ? minimum : `${minimum}–${salaryNumber.format(max)}`;
}
