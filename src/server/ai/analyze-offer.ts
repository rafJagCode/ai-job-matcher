import {
  ANALYSIS_SCHEMA_VERSION,
  FIXED_SYSTEM_PROMPT,
} from "@/features/analysis/constants";
import { AnalysisOutputSchema } from "@/features/analysis/schemas";
import type {
  AnalyzeStatusRequest,
  AnalyzeStatusResponse,
  OfferAnalysis,
  OpenRouterModelId,
} from "@/features/analysis/types";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";
import { isOwnerApiKey } from "../db/client";
import {
  getAnalysisCacheRepository,
  type AnalysisCacheEntry,
  type AnalysisCacheRepository,
} from "../repositories/analysis-cache-repository";
import {
  getOfferRepository,
  type OfferRepository,
} from "../repositories/offer-repository";
import { buildCanonicalOfferPayload, computeAnalysisCacheKey } from "./hash";
import { callOpenRouterAnalysis } from "./openrouter";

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

function getCacheKey(
  offer: UnifiedOffer,
  {
    userPrompt,
    modelId,
  }: Pick<AnalyzeSingleOfferInput, "userPrompt" | "modelId">,
): string {
  return computeAnalysisCacheKey({
    offer,
    systemPrompt: FIXED_SYSTEM_PROMPT,
    userPrompt,
    modelId,
    schemaVersion: ANALYSIS_SCHEMA_VERSION,
  });
}

function toOfferAnalysis(
  offerKey: string,
  entry: AnalysisCacheEntry,
  cached: boolean,
  userPrompt: string,
): OfferAnalysis {
  return {
    offerKey,
    result: entry.result,
    mode: "live",
    modelId: entry.modelId,
    userPrompt: entry.userPrompt ?? userPrompt,
    cached,
    analyzedAt: entry.createdAt,
  };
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
  deps: AnalyzeOfferDeps = {},
): Promise<OfferAnalysis> {
  const { offerKey, userPrompt, modelId, signal } = input;
  const owner = isOwnerApiKey(input.apiKey);
  const offerRepository = deps.offerRepository ?? getOfferRepository();
  const offer = await offerRepository.getOfferByKey(offerKey);

  if (!offer) {
    throw new AnalyzeOfferDomainError(
      "OFFER_NOT_FOUND",
      "The requested offer was not found.",
    );
  }

  const cacheRepository = deps.cacheRepository ?? getAnalysisCacheRepository();
  const cacheKey = getCacheKey(offer, input);
  const cachedEntry = await cacheRepository.get(cacheKey);
  if (cachedEntry) {
    if (owner && !cachedEntry.isPinned && cacheRepository.pin) {
      await cacheRepository.pin(cacheKey);
    }
    return toOfferAnalysis(offerKey, cachedEntry, true, userPrompt);
  }

  const apiKey = input.apiKey?.trim();
  if (!apiKey) {
    throw new AnalyzeOfferDomainError(
      "MISSING_API_KEY",
      "An OpenRouter API key is required for analysis.",
    );
  }

  const callModel = deps.callModel ?? callOpenRouterAnalysis;
  const result = AnalysisOutputSchema.parse(
    await callModel({
      apiKey,
      modelId,
      systemPrompt: FIXED_SYSTEM_PROMPT,
      userPrompt,
      offerPayload: buildCanonicalOfferPayload(offer),
      signal,
    }),
  );
  const entry: AnalysisCacheEntry = {
    cacheKey,
    offerKey,
    modelId,
    schemaVersion: ANALYSIS_SCHEMA_VERSION,
    userPrompt,
    result,
    createdAt: new Date().toISOString(),
    isPinned: owner,
  };

  await cacheRepository.set(entry);
  return toOfferAnalysis(offerKey, entry, false, userPrompt);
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
  deps: Pick<AnalyzeOfferDeps, "offerRepository" | "cacheRepository"> = {},
): Promise<AnalyzeStatusResponse> {
  const offerRepository = deps.offerRepository ?? getOfferRepository();
  const cacheRepository = deps.cacheRepository ?? getAnalysisCacheRepository();
  const offerKeys = [...new Set(input.offerKeys)];
  const offers = await Promise.all(
    offerKeys.map(async (offerKey) => ({
      offerKey,
      offer: await offerRepository.getOfferByKey(offerKey as OfferKey),
    })),
  );
  const lookups = offers.flatMap(({ offerKey, offer }) =>
    offer ? [{ offerKey, cacheKey: getCacheKey(offer, input) }] : [],
  );
  const cacheKeys = [...new Set(lookups.map(({ cacheKey }) => cacheKey))];
  const entries = await cacheRepository.getMany(cacheKeys);
  const cached: AnalyzeStatusResponse["cached"] = {};
  const uncachedKeys: AnalyzeStatusResponse["uncachedKeys"] = [];

  for (const { offerKey, cacheKey } of lookups) {
    const entry = entries[cacheKey];
    if (entry) {
      cached[offerKey] = toOfferAnalysis(
        offerKey,
        entry,
        true,
        input.userPrompt,
      );
    } else {
      uncachedKeys.push(offerKey);
    }
  }

  return { cached, uncachedKeys };
}
