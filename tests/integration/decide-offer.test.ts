import { mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DECISION_SCHEMA_VERSION,
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
  FIXED_DECISION_SYSTEM_PROMPT,
} from "@/features/analysis/constants";
import { getOfferKey } from "@/features/offers/filtering";
import type { UnifiedOffer } from "@/features/offers/types";
import { computeDecisionCacheKey } from "@/server/ai/hash";
import {
  LocalJsonDecisionCacheRepository,
  type DecisionCacheEntry,
} from "@/server/repositories/decision-cache-repository";

const offer: UnifiedOffer = {
  title: "Frontend Engineer",
  company: "Example Studio",
  description: "Build accessible React applications.",
  locations: ["Warsaw"],
  workMode: "remote",
  categories: ["Frontend"],
  experienceLevels: ["mid"],
  employmentTypes: ["B2B"],
  salaries: [],
  salaryMonthlyMin: null,
  salaryMonthlyMax: null,
  salaryCurrency: null,
  skills: [{ name: "React", requirement: "required", level: null }],
  languages: [],
  benefits: [],
  source: "justjoin",
  externalId: "frontend",
  url: "https://example.com/offers/frontend",
  companyLogoUrl: null,
  isActive: true,
  publishedAt: null,
  expiresAt: null,
  updatedAt: null,
  scrapedAt: "2026-01-02T00:00:00Z",
};

const request = {
  offerKey: getOfferKey(offer),
  decisionPrompt: DEFAULT_DECISION_PROMPT,
  modelId: DEFAULT_DECISION_MODEL_ID,
};

const modelResult: Pick<DecisionCacheEntry, "decision" | "probability"> = {
  decision: "pass",
  probability: 0.88,
};

function makeCacheEntry(): DecisionCacheEntry {
  return {
    ...request,
    ...modelResult,
    cacheKey: computeDecisionCacheKey({
      offer,
      systemPrompt: FIXED_DECISION_SYSTEM_PROMPT,
      decisionPrompt: request.decisionPrompt,
      modelId: request.modelId,
      schemaVersion: DECISION_SCHEMA_VERSION,
    }),
    schemaVersion: DECISION_SCHEMA_VERSION,
    createdAt: "2026-01-03T12:00:00Z",
  };
}

describe("LocalJsonDecisionCacheRepository", () => {
  it("preserves concurrent writes from repositories sharing a file", async () => {
    const directory = await mkdtemp(
      path.join(tmpdir(), "job-matcher-decisions-"),
    );
    const filePath = path.join(directory, "decision-cache.json");
    const firstRepository = new LocalJsonDecisionCacheRepository(filePath);
    const secondRepository = new LocalJsonDecisionCacheRepository(filePath);
    const first = makeCacheEntry();
    const second = {
      ...first,
      cacheKey: "second-key",
      decision: "reject",
      probability: 0.22,
    } satisfies DecisionCacheEntry;

    try {
      await Promise.all([
        firstRepository.set(first),
        secondRepository.set(second),
      ]);

      expect(await firstRepository.get(first.cacheKey)).toEqual(first);
      expect(
        await secondRepository.getMany([
          first.cacheKey,
          second.cacheKey,
          "missing",
        ]),
      ).toEqual({
        [first.cacheKey]: first,
        [second.cacheKey]: second,
      });
    } finally {
      await rm(filePath, { force: true });
      await rmdir(directory);
    }
  });
});
