import type {
  AnalyzeStatusRequest,
  AnalyzeStatusResponse,
  OfferAnalysis,
  OpenRouterModelId,
} from "@/features/analysis/types";
import type { OfferKey } from "@/features/offers/types";
import type { AnalysisCacheRepository } from "../repositories/analysis-cache-repository";
import type { OfferRepository } from "../repositories/offer-repository";
import type { callOpenRouterAnalysis } from "./openrouter";

/** Optional overrides for the configured repositories and model caller. */
export type AnalyzeOfferDeps = {
  offerRepository?: OfferRepository;
  cacheRepository?: AnalysisCacheRepository;
  callModel?: typeof callOpenRouterAnalysis;
};

export type AnalyzeSingleOfferInput = {
  offerKey: OfferKey;
  userPrompt: string;
  modelId: OpenRouterModelId;
  apiKey?: string;
  signal?: AbortSignal;
};

export type AnalyzeOfferDomainErrorCode = "OFFER_NOT_FOUND" | "MISSING_API_KEY";

/** A Live analysis request that cannot proceed with the given input. */
export class AnalyzeOfferDomainError extends Error {
  readonly code: AnalyzeOfferDomainErrorCode;

  constructor(code: AnalyzeOfferDomainErrorCode, message: string) {
    super(message);
    this.name = "AnalyzeOfferDomainError";
    this.code = code;
  }
}

/**
 * Loads the offer and derives its Live cache key using the fixed system prompt,
 * user prompt, model ID, and current schema version. Rejects with OFFER_NOT_FOUND
 * when the repository has no matching offer.
 *
 * Returns a cache hit with cached set to true and the entry's creation time as
 * analyzedAt. On a miss, rejects with MISSING_API_KEY when the key is absent or
 * blank. Otherwise forwards the abort signal to the model caller, stores the
 * successful result, and returns it with cached set to false. Both paths use
 * the requested offer key in the response. Failed or aborted model calls do
 * not populate the cache.
 */
export async function analyzeSingleOffer(
  input: AnalyzeSingleOfferInput,
  deps?: AnalyzeOfferDeps,
): Promise<OfferAnalysis> {
  void input;
  void deps;
  throw new Error("Not implemented");
}

/**
 * Checks the Live cache for the given prompt and model using the same key
 * derivation as analyzeSingleOffer. Returns cached analyses indexed by requested
 * offer key and lists uncached offer keys in request order. Checks each distinct
 * key once and omits unknown offers from both results. A status check uses only
 * the repositories and requires no API key.
 */
export async function getAnalysisCacheStatus(
  input: AnalyzeStatusRequest,
  deps?: Pick<AnalyzeOfferDeps, "offerRepository" | "cacheRepository">,
): Promise<AnalyzeStatusResponse> {
  void input;
  void deps;
  throw new Error("Not implemented");
}
