import { describe, expect, it } from "vitest";
import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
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

function makeDecision(
  offerKey: string,
  decision: OfferDecision["decision"],
): OfferDecision {
  return {
    offerKey,
    decision,
    probability: decision === "pass" ? 0.8 : 0.2,
    mode: "demo",
    modelId: "demo-model",
    decisionPrompt: "Evaluate the role against the candidate's preferences.",
    cached: false,
    decidedAt: "2026-01-01T00:00:00Z",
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
      passedCount: 0,
      screenedCount: 0,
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

    expect(computeAnalyticsStats(offers, {}, {})).toEqual({
      totalFiltered: 2,
      passedCount: 0,
      screenedCount: 0,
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
      passedCount: 0,
      screenedCount: 0,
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

  it("counts passed and screened offers independently of match scores", () => {
    const offers = [
      makeOffer("passed"),
      makeOffer("rejected"),
      makeOffer("shared-id", "solidjobs"),
    ];
    const analysesByKey = {
      "solidjobs:shared-id": makeAnalysis("solidjobs:shared-id", 90),
    };
    const decisionsByKey = {
      "justjoin:passed": makeDecision("justjoin:passed", "pass"),
      "justjoin:rejected": makeDecision("justjoin:rejected", "reject"),
      "justjoin:shared-id": makeDecision("justjoin:shared-id", "pass"),
      "justjoin:outside": makeDecision("justjoin:outside", "reject"),
    };

    expect(
      computeAnalyticsStats(offers, analysesByKey, decisionsByKey),
    ).toMatchObject({
      passedCount: 1,
      screenedCount: 2,
      analyzedCount: 1,
      averageScore: 90,
      strongMatches: 1,
    });
  });
});
