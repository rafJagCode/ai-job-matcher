import type { OpenRouterModelId } from "@/features/analysis/types";
import type { UnifiedOffer } from "@/features/offers/types";

/** The offer fields supplied to the model and included in the cache key. */
export type CanonicalOfferPayload = Pick<
  UnifiedOffer,
  | "title"
  | "company"
  | "description"
  | "locations"
  | "workMode"
  | "categories"
  | "experienceLevels"
  | "employmentTypes"
  | "salaries"
  | "salaryMonthlyMin"
  | "salaryMonthlyMax"
  | "salaryCurrency"
  | "skills"
  | "languages"
  | "benefits"
>;

/**
 * Selects only the canonical fields, preserving nulls, empty arrays, and array
 * order. Carries the raw salaries and monthly fields through unchanged and
 * excludes offer identity, publication and scrape metadata, URLs, and status.
 */
export function buildCanonicalOfferPayload(
  offer: UnifiedOffer,
): CanonicalOfferPayload {
  void offer;
  throw new Error("Not implemented");
}

/**
 * Returns a deterministic SHA-256 digest as 64 lowercase hex characters.
 * Hashes the UTF-8 serialization of the canonical offer payload, exact system
 * and user prompts, model ID, and schema version, with stable object property
 * ordering at every level. Excluded offer metadata and input property order
 * have no effect on the digest.
 */
export function computeAnalysisCacheKey(input: {
  offer: UnifiedOffer;
  systemPrompt: string;
  userPrompt: string;
  modelId: OpenRouterModelId;
  schemaVersion: string;
}): string {
  void input;
  throw new Error("Not implemented");
}
