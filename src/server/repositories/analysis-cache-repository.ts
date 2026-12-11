import type {
  AnalysisOutput,
  OpenRouterModelId,
} from "@/features/analysis/types";
import type { OfferKey } from "@/features/offers/types";

/** A validated Live result with its originating offer and creation timestamp. */
export type AnalysisCacheEntry = {
  cacheKey: string;
  offerKey: OfferKey;
  modelId: OpenRouterModelId;
  schemaVersion: string;
  result: AnalysisOutput;
  createdAt: string;
};

/** Storage for Live results. Demo results come from static fixtures. */
export interface AnalysisCacheRepository {
  /** Returns the entry for a cache key, or null on a miss. */
  get(cacheKey: string): Promise<AnalysisCacheEntry | null>;

  /**
   * Returns hits indexed by cache key. Omits misses, collapses duplicate keys,
   * and returns an empty record for empty input or a complete miss.
   */
  getMany(cacheKeys: string[]): Promise<Record<string, AnalysisCacheEntry>>;

  /** Inserts or replaces an entry by its cache key. */
  set(entry: AnalysisCacheEntry): Promise<void>;
}

/** Returns the configured Live cache repository backed by JSON in development. */
export function getAnalysisCacheRepository(): AnalysisCacheRepository {
  throw new Error("Not implemented");
}
