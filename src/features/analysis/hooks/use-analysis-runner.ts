"use client";

import type { OfferKey } from "@/features/offers/types";
import type { AnalysisRunnerStatus } from "../store/analysis-store";

export type UseAnalysisRunnerResult = {
  run: () => Promise<void>;
  cancel: () => void;
  retryFailed: () => Promise<void>;
  refreshCacheStatus: () => Promise<void>;
  analyzeSingle: (offerKey: OfferKey) => Promise<void>;
  isCheckingCache: boolean;
  cachedCount: number;
  toAnalyzeCount: number;
  completedCount: number;
  failedCount: number;
  totalCount: number;
  status: AnalysisRunnerStatus;
};

/**
 * Exposes analysis actions and queue progress for the active mode. Demo runs
 * use precomputed fixtures. Live runs check the cache and send the in-memory
 * API key in request headers when model execution is needed.
 */
export function useAnalysisRunner(): UseAnalysisRunnerResult {
  throw new Error("Not implemented");
}
