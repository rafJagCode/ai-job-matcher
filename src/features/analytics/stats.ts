import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
import { getOfferKey } from "@/features/offers/filtering";
import type { UnifiedOffer } from "@/features/offers/types";

export type ScoreBucketLabel = "0-24" | "25-49" | "50-74" | "75-100";

export type ScoreBucket = { label: ScoreBucketLabel; count: number };

export type AnalyticsStats = {
  totalFiltered: number;
  passedCount: number;
  screenedCount: number;
  analyzedCount: number;
  averageScore: number | null;
  strongMatches: number;
  distribution: ScoreBucket[];
};

/**
 * Summarizes the supplied offers. Looks up each offer's screening decision
 * and analysis by its composite key. Analyzed offers contribute
 * their matchScore to the count, the unrounded mean, and exactly one inclusive
 * bucket. A score of 75 or higher counts as a strong match.
 *
 * Always returns all four buckets in ascending score order, including empty
 * buckets. With no analyzed offers, averageScore is null and all analysis
 * counts are zero.
 */
export function computeAnalyticsStats(
  offers: UnifiedOffer[],
  analysesByKey: Record<string, OfferAnalysis>,
  decisionsByKey?: Record<string, OfferDecision>,
): AnalyticsStats {
  const buckets: (ScoreBucket & { max: number })[] = [
    { label: "0-24", count: 0, max: 24 },
    { label: "25-49", count: 0, max: 49 },
    { label: "50-74", count: 0, max: 74 },
    { label: "75-100", count: 0, max: 100 },
  ];
  let analyzedCount = 0;
  let totalScore = 0;
  let strongMatches = 0;
  let passedCount = 0;
  let screenedCount = 0;

  for (const offer of offers) {
    const key = getOfferKey(offer);
    const decision = decisionsByKey?.[key];
    if (decision) {
      screenedCount++;
      if (decision.decision === "pass") passedCount++;
    }

    const analysis = analysesByKey[key];
    if (!analysis) continue;

    const { matchScore } = analysis.result;
    analyzedCount++;
    totalScore += matchScore;
    if (matchScore >= 75) strongMatches++;

    const bucket = buckets.find(({ max }) => matchScore <= max);
    if (bucket) bucket.count++;
  }

  return {
    totalFiltered: offers.length,
    passedCount,
    screenedCount,
    analyzedCount,
    averageScore: analyzedCount === 0 ? null : totalScore / analyzedCount,
    strongMatches,
    distribution: buckets.map(({ label, count }) => ({ label, count })),
  };
}
