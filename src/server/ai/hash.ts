import { createHash } from "node:crypto";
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
  return {
    title: offer.title,
    company: offer.company,
    description: offer.description,
    locations: offer.locations,
    workMode: offer.workMode,
    categories: offer.categories,
    experienceLevels: offer.experienceLevels,
    employmentTypes: offer.employmentTypes,
    salaries: offer.salaries,
    salaryMonthlyMin: offer.salaryMonthlyMin,
    salaryMonthlyMax: offer.salaryMonthlyMax,
    salaryCurrency: offer.salaryCurrency,
    skills: offer.skills,
    languages: offer.languages,
    benefits: offer.benefits,
  };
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
  return hashCanonicalPayload({
    schemaVersion: input.schemaVersion,
    modelId: input.modelId,
    systemPrompt: input.systemPrompt,
    userPrompt: input.userPrompt,
    offer: buildCanonicalOfferPayload(input.offer),
  });
}

/** Hashes the canonical offer and decision parameters in a distinct domain. */
export function computeDecisionCacheKey(input: {
  offer: UnifiedOffer;
  systemPrompt: string;
  decisionPrompt: string;
  modelId: OpenRouterModelId;
  schemaVersion: string;
}): string {
  return hashCanonicalPayload({
    kind: "decision",
    schemaVersion: input.schemaVersion,
    modelId: input.modelId,
    systemPrompt: input.systemPrompt,
    decisionPrompt: input.decisionPrompt,
    offer: buildCanonicalOfferPayload(input.offer),
  });
}

function hashCanonicalPayload(payload: object): string {
  const canonicalJson = JSON.stringify(payload, (_key, value: unknown) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return value;
    }

    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, record[key]]),
    );
  });

  return createHash("sha256").update(canonicalJson).digest("hex");
}
