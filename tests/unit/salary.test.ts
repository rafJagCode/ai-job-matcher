import { describe, expect, it } from "vitest";
import {
  APPROX_FX_TO_PLN,
  formatOfferSalary,
  getOfferMonthlyPlnRange,
  GROSS_TO_NET_APPROX_FACTOR,
  normalizeSalaryEntryToMonthlyPln,
  SALARY_PERIOD_TO_MONTH_MULTIPLIER,
} from "@/features/offers/salary";
import type { UnifiedOffer, UnifiedSalary } from "@/features/offers/types";

function makeSalary(overrides: Partial<UnifiedSalary> = {}): UnifiedSalary {
  return {
    min: 10_000,
    max: 15_000,
    currency: "PLN",
    period: "MONTH",
    employmentType: "B2B",
    taxType: "NET",
    ...overrides,
  };
}

function makeOffer(overrides: Partial<UnifiedOffer> = {}): UnifiedOffer {
  return {
    externalId: "developer",
    source: "justjoin",
    url: "https://example.com/offers/developer",
    title: "Software Developer",
    company: "Example Studio",
    companyLogoUrl: null,
    description: "",
    locations: [],
    workMode: "remote",
    categories: [],
    experienceLevels: [],
    employmentTypes: [],
    salaries: [],
    salaryMonthlyMin: null,
    salaryMonthlyMax: null,
    salaryCurrency: null,
    skills: [],
    languages: [],
    benefits: [],
    isActive: true,
    publishedAt: null,
    expiresAt: null,
    updatedAt: null,
    scrapedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("normalizeSalaryEntryToMonthlyPln", () => {
  it("preserves exact PLN monthly net bounds", () => {
    const salary = makeSalary({ min: 10_000.25, max: 15_000.75 });

    expect(normalizeSalaryEntryToMonthlyPln(salary)).toEqual({
      min: 10_000.25,
      max: 15_000.75,
    });
  });

  it("applies the gross-to-net factor to PLN monthly gross pay", () => {
    const salary = makeSalary({
      taxType: "GROSS",
      employmentType: "EMPLOYMENT",
    });
    const result = normalizeSalaryEntryToMonthlyPln(salary);

    expect(result?.min).toBeCloseTo(10_000 * GROSS_TO_NET_APPROX_FACTOR, 8);
    expect(result?.max).toBeCloseTo(15_000 * GROSS_TO_NET_APPROX_FACTOR, 8);
  });

  it("scales EUR hourly net pay by working hours and the EUR exchange rate", () => {
    const salary = makeSalary({
      min: 20,
      max: 35,
      currency: "EUR",
      period: "HOUR",
    });
    const result = normalizeSalaryEntryToMonthlyPln(salary);
    const hoursPerMonth = SALARY_PERIOD_TO_MONTH_MULTIPLIER.HOUR;
    const eurToPln = APPROX_FX_TO_PLN.EUR!;

    expect(result?.min).toBeCloseTo(20 * hoursPerMonth * eurToPln, 8);
    expect(result?.max).toBeCloseTo(35 * hoursPerMonth * eurToPln, 8);
  });

  it("scales PLN daily net pay by working days per month", () => {
    const salary = makeSalary({ min: 400, max: 600, period: "DAY" });
    const daysPerMonth = SALARY_PERIOD_TO_MONTH_MULTIPLIER.DAY;

    expect(normalizeSalaryEntryToMonthlyPln(salary)).toEqual({
      min: 400 * daysPerMonth,
      max: 600 * daysPerMonth,
    });
  });

  it("divides GBP annual gross pay by 12 and applies FX and the gross factor", () => {
    const salary = makeSalary({
      min: 48_001,
      max: 72_002,
      currency: "GBP",
      period: "YEAR",
      taxType: "GROSS",
      employmentType: "EMPLOYMENT",
    });
    const result = normalizeSalaryEntryToMonthlyPln(salary);
    const gbpToPln = APPROX_FX_TO_PLN.GBP!;

    expect(result?.min).toBeCloseTo(
      (48_001 / 12) * gbpToPln * GROSS_TO_NET_APPROX_FACTOR,
      8,
    );
    expect(result?.max).toBeCloseTo(
      (72_002 / 12) * gbpToPln * GROSS_TO_NET_APPROX_FACTOR,
      8,
    );
  });

  it("returns null when both salary bounds are missing", () => {
    expect(
      normalizeSalaryEntryToMonthlyPln(makeSalary({ min: null, max: null })),
    ).toBeNull();
  });

  it("returns null for an unsupported currency", () => {
    expect(
      normalizeSalaryEntryToMonthlyPln(makeSalary({ currency: "JPY" })),
    ).toBeNull();
  });
});

describe("getOfferMonthlyPlnRange", () => {
  it("takes the lowest normalized minimum and the highest normalized maximum across entries", () => {
    const offer = makeOffer({
      salaries: [
        makeSalary({ min: 12_000, max: 18_000 }),
        makeSalary({ min: 2_000, max: 3_000, currency: "EUR" }),
      ],
    });

    expect(getOfferMonthlyPlnRange(offer)).toEqual({
      min: 8_600,
      max: 18_000,
      currency: "PLN",
    });
  });

  it("normalizes the legacy monthly salary fields when salaries is empty", () => {
    const offer = makeOffer({
      salaryMonthlyMin: 2_000,
      salaryMonthlyMax: 3_000,
      salaryCurrency: "EUR",
    });

    expect(getOfferMonthlyPlnRange(offer)).toEqual({
      min: 8_600,
      max: 12_900,
      currency: "PLN",
    });
  });

  it("returns null when the offer has no salary information", () => {
    expect(getOfferMonthlyPlnRange(makeOffer())).toBeNull();
  });
});

describe("formatOfferSalary", () => {
  it("formats the original pay bounds and currency in a readable string", () => {
    const offer = makeOffer({
      salaries: [makeSalary({ min: 2_500, max: 3_750, currency: "EUR" })],
    });
    const formatted = formatOfferSalary(offer);

    expect(formatted).toMatch(/\b2[,\s]?500\b/);
    expect(formatted).toMatch(/\b3[,\s]?750\b/);
    expect(formatted).toMatch(/\bEUR\b/);
  });

  it('returns "Not specified" when the offer has no salary information', () => {
    expect(formatOfferSalary(makeOffer())).toBe("Not specified");
  });
});
