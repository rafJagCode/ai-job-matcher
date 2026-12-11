import type { OfferAnalysis } from "@/features/analysis/types";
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
  void offers;
  void analysesByKey;
  throw new Error("Not implemented");
}
