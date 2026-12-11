import type { OfferAnalysis } from "@/features/analysis/types";
import { getOfferKey } from "@/features/offers/filtering";
import type { UnifiedOffer } from "@/features/offers/types";

export type ScoreBucketLabel = "0-24" | "25-49" | "50-74" | "75-100";

export type ScoreBucket = { label: ScoreBucketLabel; count: number };

export type AnalyticsStats = {
  totalFiltered: number;
  analyzedCount: number;
  averageScore: number | null;
  strongMatches: number;
  distribution: ScoreBucket[];
};

/**
 * Summarizes the entire filtered offer list before pagination. totalFiltered
 * counts every input offer. Looks up each offer's analysis by its composite key
 * and ignores analyses for offers outside the list. Analyzed offers contribute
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

  for (const offer of offers) {
    const analysis = analysesByKey[getOfferKey(offer)];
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
    analyzedCount,
    averageScore: analyzedCount === 0 ? null : totalScore / analyzedCount,
    strongMatches,
    distribution: buckets.map(({ label, count }) => ({ label, count })),
  };
}
