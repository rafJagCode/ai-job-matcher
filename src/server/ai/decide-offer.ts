import {
  DECISION_SCHEMA_VERSION,
  FIXED_DECISION_SYSTEM_PROMPT,
} from "@/features/analysis/constants";
import type {
  DecideOfferRequest,
  DecideStatusRequest,
  DecideStatusResponse,
  OfferDecision,
} from "@/features/analysis/types";
import { OfferKeySchema } from "@/features/offers/schemas";
import type { UnifiedOffer } from "@/features/offers/types";
import { isOwnerApiKey } from "../db/client";
import {
  getDecisionCacheRepository,
  type DecisionCacheEntry,
  type DecisionCacheRepository,
} from "../repositories/decision-cache-repository";
import {
  getOfferRepository,
  type OfferRepository,
} from "../repositories/offer-repository";
import { AnalyzeOfferDomainError } from "./analyze-offer";
import { buildCanonicalOfferPayload, computeDecisionCacheKey } from "./hash";
import { callOpenRouterDecision } from "./openrouter";

export type DecideOfferDeps = {
  offerRepository?: OfferRepository;
  cacheRepository?: DecisionCacheRepository;
  callDecisionModel?: typeof callOpenRouterDecision;
};

export type DecideSingleOfferInput = DecideOfferRequest & {
  apiKey?: string;
  signal?: AbortSignal;
};

function getCacheKey(
  offer: UnifiedOffer,
  {
    decisionPrompt,
    modelId,
  }: Pick<DecideOfferRequest, "decisionPrompt" | "modelId">,
): string {
  return computeDecisionCacheKey({
    offer,
    systemPrompt: FIXED_DECISION_SYSTEM_PROMPT,
    decisionPrompt,
    modelId,
    schemaVersion: DECISION_SCHEMA_VERSION,
  });
}

function toOfferDecision(
  offerKey: string,
  entry: DecisionCacheEntry,
  cached: boolean,
): OfferDecision {
  return {
    offerKey,
    decision: entry.decision,
    probability: entry.probability,
    modelId: entry.modelId,
    decisionPrompt: entry.decisionPrompt,
    mode: "live",
    cached,
    decidedAt: entry.createdAt,
  };
}

export async function decideSingleOffer(
  input: DecideSingleOfferInput,
  deps: DecideOfferDeps = {},
): Promise<OfferDecision> {
  const { decisionPrompt, modelId, signal } = input;
  const owner = isOwnerApiKey(input.apiKey);
  const offerRepository = deps.offerRepository ?? getOfferRepository();
  const key = OfferKeySchema.safeParse(input.offerKey);
  const offer = key.success
    ? await offerRepository.getOfferByKey(key.data)
    : null;

  if (!key.success || !offer) {
    throw new AnalyzeOfferDomainError(
      "OFFER_NOT_FOUND",
      "The requested offer was not found.",
    );
  }

  const offerKey = key.data;
  const cacheRepository = deps.cacheRepository ?? getDecisionCacheRepository();
  const cacheKey = getCacheKey(offer, input);
  const cachedEntry = await cacheRepository.get(cacheKey);
  if (cachedEntry) {
    if (owner && !cachedEntry.isPinned && cacheRepository.pin) {
      await cacheRepository.pin(cacheKey);
    }
    return toOfferDecision(offerKey, cachedEntry, true);
  }

  const apiKey = input.apiKey?.trim();
  if (!apiKey) {
    throw new AnalyzeOfferDomainError(
      "MISSING_API_KEY",
      "An OpenRouter API key is required for a decision.",
    );
  }

  const callDecisionModel = deps.callDecisionModel ?? callOpenRouterDecision;
  const { decision, probability } = await callDecisionModel({
    apiKey,
    modelId,
    instructions: FIXED_DECISION_SYSTEM_PROMPT,
    decisionPrompt,
    offerPayload: buildCanonicalOfferPayload(offer),
    signal,
  });
  const entry: DecisionCacheEntry = {
    cacheKey,
    offerKey,
    modelId,
    schemaVersion: DECISION_SCHEMA_VERSION,
    decisionPrompt,
    decision,
    probability,
    createdAt: new Date().toISOString(),
    isPinned: owner,
  };

  await cacheRepository.set(entry);
  return toOfferDecision(offerKey, entry, false);
}

export async function getDecisionCacheStatus(
  input: DecideStatusRequest,
  deps: Pick<DecideOfferDeps, "offerRepository" | "cacheRepository"> = {},
): Promise<DecideStatusResponse> {
  const offerRepository = deps.offerRepository ?? getOfferRepository();
  const cacheRepository = deps.cacheRepository ?? getDecisionCacheRepository();
  const lookups = await Promise.all(
    [...new Set(input.offerKeys)].map(async (offerKey) => {
      const key = OfferKeySchema.safeParse(offerKey);
      const offer = key.success
        ? await offerRepository.getOfferByKey(key.data)
        : null;
      return offer ? { offerKey, cacheKey: getCacheKey(offer, input) } : null;
    }),
  );
  const cacheKeys = lookups.flatMap((lookup) =>
    lookup ? [lookup.cacheKey] : [],
  );
  const entries = await cacheRepository.getMany([...new Set(cacheKeys)]);
  const cached: DecideStatusResponse["cached"] = {};
  const uncachedKeys: string[] = [];

  for (const lookup of lookups) {
    if (lookup) {
      const { offerKey, cacheKey } = lookup;
      const entry = entries[cacheKey];
      if (entry) {
        cached[offerKey] = toOfferDecision(offerKey, entry, true);
      } else {
        uncachedKeys.push(offerKey);
      }
    }
  }

  return { cached, uncachedKeys };
}
