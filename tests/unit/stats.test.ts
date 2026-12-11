import { describe, expect, it } from "vitest";
import type { OfferAnalysis } from "@/features/analysis/types";
import { computeAnalyticsStats } from "@/features/analytics/stats";
import type { UnifiedOffer } from "@/features/offers/types";

function makeOffer(
  externalId: string,
  source: UnifiedOffer["source"] = "justjoin",
): UnifiedOffer {
  return {
    externalId,
    source,
    url: `https://example.com/offers/${externalId}`,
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
  };
}

function makeAnalysis(offerKey: string, matchScore: number): OfferAnalysis {
  return {
    offerKey,
    result: {
      matchScore,
      reasoning: "The candidate was evaluated against the role requirements.",
      strengths: [],
      gaps: [],
      uncertainties: [],
    },
    mode: "demo",
    modelId: "demo-model",
    cached: false,
    analyzedAt: "2026-01-01T00:00:00Z",
  };
}

describe("computeAnalyticsStats", () => {
  it("counts filtered offers and summarizes scores across all bucket boundaries", () => {
    const scores = [0, 24, 25, 49, 50, 62, 74, 75, 81, 90, 100];
    const offers = scores.map((score) => makeOffer(`score-${score}`));
    const analysesByKey = Object.fromEntries(
      scores.map((score) => {
        const key = `justjoin:score-${score}`;
        return [key, makeAnalysis(key, score)] as const;
      }),
    );

    expect(
      computeAnalyticsStats(
        [...offers, makeOffer("unanalyzed")],
        analysesByKey,
      ),
    ).toEqual({
      totalFiltered: 12,
      analyzedCount: 11,
      averageScore: 630 / 11,
      strongMatches: 4,
      distribution: [
        { label: "0-24", count: 2 },
        { label: "25-49", count: 2 },
        { label: "50-74", count: 3 },
        { label: "75-100", count: 4 },
      ],
    });
  });

  it("returns a null average and zero analysis counts when no filtered offer is analyzed", () => {
    const offers = [makeOffer("frontend"), makeOffer("backend")];

    expect(computeAnalyticsStats(offers, {})).toEqual({
      totalFiltered: 2,
      analyzedCount: 0,
      averageScore: null,
      strongMatches: 0,
      distribution: [
        { label: "0-24", count: 0 },
        { label: "25-49", count: 0 },
        { label: "50-74", count: 0 },
        { label: "75-100", count: 0 },
      ],
    });
  });

  it("ignores analyses outside the filtered list, even when an external ID matches", () => {
    const offers = [makeOffer("shared-id", "solidjobs"), makeOffer("included")];
    const analysesByKey = {
      "justjoin:included": makeAnalysis("justjoin:included", 50),
      "justjoin:shared-id": makeAnalysis("justjoin:shared-id", 100),
      "justjoin:outside": makeAnalysis("justjoin:outside", 24),
    };

    expect(computeAnalyticsStats(offers, analysesByKey)).toEqual({
      totalFiltered: 2,
      analyzedCount: 1,
      averageScore: 50,
      strongMatches: 0,
      distribution: [
        { label: "0-24", count: 0 },
        { label: "25-49", count: 0 },
        { label: "50-74", count: 1 },
        { label: "75-100", count: 0 },
      ],
    });
  });
});
