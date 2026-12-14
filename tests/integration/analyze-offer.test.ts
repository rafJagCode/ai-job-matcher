import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANALYSIS_SCHEMA_VERSION,
  DEFAULT_OPENROUTER_MODEL_ID,
  FIXED_SYSTEM_PROMPT,
} from "@/features/analysis/constants";
import type { AnalysisOutput } from "@/features/analysis/types";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";
import {
  AnalyzeOfferDomainError,
  analyzeSingleOffer,
  getAnalysisCacheStatus,
  type AnalyzeSingleOfferInput,
} from "@/server/ai/analyze-offer";
import {
  computeAnalysisCacheKey,
  type CanonicalOfferPayload,
} from "@/server/ai/hash";
import { callOpenRouterAnalysis } from "@/server/ai/openrouter";
import type {
  AnalysisCacheEntry,
  AnalysisCacheRepository,
} from "@/server/repositories/analysis-cache-repository";
import type { OfferRepository } from "@/server/repositories/offer-repository";

vi.mock(import("@/server/ai/openrouter"), () => ({
  callOpenRouterAnalysis: vi.fn<typeof callOpenRouterAnalysis>(),
}));

vi.mock(import("@/server/repositories/offer-repository"), () => ({
  getOfferRepository: () => {
    throw new Error("Use the injected offer repository in this test.");
  },
}));

vi.mock(import("@/server/repositories/analysis-cache-repository"), () => ({
  getAnalysisCacheRepository: () => {
    throw new Error("Use the injected cache repository in this test.");
  },
}));

const offerPayload: CanonicalOfferPayload = {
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
};

const offer: UnifiedOffer = {
  ...structuredClone(offerPayload),
  source: "justjoin",
  externalId: "frontend",
  url: "https://example.com/offers/frontend",
  companyLogoUrl: null,
  isActive: true,
  publishedAt: "2026-01-01T00:00:00Z",
  expiresAt: null,
  updatedAt: null,
  scrapedAt: "2026-01-02T00:00:00Z",
};

const request = {
  offerKey: "justjoin:frontend",
  userPrompt: "I build accessible React apps and prefer remote roles.",
  modelId: DEFAULT_OPENROUTER_MODEL_ID,
} satisfies AnalyzeSingleOfferInput;

const modelResult: AnalysisOutput = {
  matchScore: 82,
  reasoning: "The candidate has relevant React and accessibility experience.",
  strengths: ["React", "Accessibility"],
  gaps: [],
  uncertainties: ["The offer does not specify compensation."],
};

const requestsWithoutAnApiKey = [
  { label: "an omitted API key", input: request },
  { label: "an empty API key", input: { ...request, apiKey: "" } },
];

function expectedCacheKey(): string {
  return computeAnalysisCacheKey({
    offer,
    systemPrompt: FIXED_SYSTEM_PROMPT,
    userPrompt: request.userPrompt,
    modelId: request.modelId,
    schemaVersion: ANALYSIS_SCHEMA_VERSION,
  });
}

function makeCacheEntry(): AnalysisCacheEntry {
  return {
    cacheKey: expectedCacheKey(),
    offerKey: request.offerKey,
    modelId: request.modelId,
    schemaVersion: ANALYSIS_SCHEMA_VERSION,
    result: { ...modelResult, matchScore: 76 },
    createdAt: "2026-01-03T12:00:00Z",
  };
}

function makeDeps(
  offers: UnifiedOffer[],
  cachedEntries: AnalysisCacheEntry[] = [],
) {
  const offersByKey = new Map<OfferKey, UnifiedOffer>(
    offers.map((item) => [`${item.source}:${item.externalId}`, item]),
  );
  const cacheByKey = new Map(
    cachedEntries.map((entry) => [entry.cacheKey, entry]),
  );

  const offerRepository: OfferRepository = {
    getOfferByKey: async (key) => offersByKey.get(key) ?? null,
    getAllActiveOffers: async () => offers.filter((item) => item.isActive),
    getFilterOptions: async () => {
      throw new Error("Analysis does not request filter options.");
    },
  };
  const cacheRepository = {
    get: async (key) => cacheByKey.get(key) ?? null,
    getMany: async (keys) => {
      const hits: Record<string, AnalysisCacheEntry> = {};
      for (const key of keys) {
        const entry = cacheByKey.get(key);
        if (entry) {
          hits[key] = entry;
        }
      }
      return hits;
    },
    set: vi.fn<AnalysisCacheRepository["set"]>(async (entry) => {
      cacheByKey.set(entry.cacheKey, entry);
    }),
    pin: vi
      .fn<NonNullable<AnalysisCacheRepository["pin"]>>()
      .mockResolvedValue(undefined),
  } satisfies AnalysisCacheRepository;
  const callModel = vi
    .fn<typeof callOpenRouterAnalysis>()
    .mockResolvedValue(modelResult);

  return { offerRepository, cacheRepository, callModel };
}

describe("analyzeSingleOffer", () => {
  beforeEach(() => {
    vi.stubEnv("OWNER_KEY_HASH", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(requestsWithoutAnApiKey)(
    "returns a Live cache hit with $label and skips the model",
    async ({ input }) => {
      const entry = makeCacheEntry();
      const deps = makeDeps([offer], [entry]);

      await expect(analyzeSingleOffer(input, deps)).resolves.toEqual({
        offerKey: request.offerKey,
        result: entry.result,
        mode: "live",
        modelId: request.modelId,
        userPrompt: request.userPrompt,
        cached: true,
        analyzedAt: entry.createdAt,
      });
      expect(deps.callModel).not.toHaveBeenCalled();
      expect(deps.cacheRepository.set).not.toHaveBeenCalled();
    },
  );

  it("calls the model with the canonical offer and persists a Live cache miss", async () => {
    const deps = makeDeps([offer]);
    const apiKey = "test-api-key";

    const analysis = await analyzeSingleOffer({ ...request, apiKey }, deps);

    expect(deps.callModel).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        apiKey,
        modelId: request.modelId,
        systemPrompt: FIXED_SYSTEM_PROMPT,
        userPrompt: request.userPrompt,
        offerPayload,
      }),
    );
    expect(analysis).toMatchObject({
      offerKey: request.offerKey,
      result: modelResult,
      mode: "live",
      modelId: request.modelId,
      userPrompt: request.userPrompt,
      cached: false,
    });
    expect(analysis.analyzedAt).toBeTruthy();
    expect(deps.cacheRepository.set).toHaveBeenCalledExactlyOnceWith({
      cacheKey: expectedCacheKey(),
      offerKey: request.offerKey,
      modelId: request.modelId,
      schemaVersion: ANALYSIS_SCHEMA_VERSION,
      userPrompt: request.userPrompt,
      result: modelResult,
      createdAt: analysis.analyzedAt,
      isPinned: false,
    });
  });

  it("pins a cache miss for the owner API key", async () => {
    const apiKey = "owner-api-key";
    vi.stubEnv(
      "OWNER_KEY_HASH",
      createHash("sha256").update(apiKey).digest("hex"),
    );
    const deps = makeDeps([offer]);

    await analyzeSingleOffer({ ...request, apiKey }, deps);

    expect(deps.cacheRepository.set).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ cacheKey: expectedCacheKey(), isPinned: true }),
    );
  });

  it("pins a previously unpinned cache hit for the owner API key", async () => {
    const apiKey = "owner-api-key";
    vi.stubEnv(
      "OWNER_KEY_HASH",
      createHash("sha256").update(apiKey).digest("hex"),
    );
    const entry = makeCacheEntry();
    const deps = makeDeps([offer], [entry]);

    await expect(
      analyzeSingleOffer({ ...request, apiKey }, deps),
    ).resolves.toMatchObject({
      cached: true,
    });
    expect(deps.cacheRepository.pin).toHaveBeenCalledExactlyOnceWith(
      entry.cacheKey,
    );
    expect(deps.callModel).not.toHaveBeenCalled();
  });

  it.each(requestsWithoutAnApiKey)(
    "rejects a cache miss with $label without calling the model or writing to cache",
    async ({ input }) => {
      const deps = makeDeps([offer]);

      const analysis = analyzeSingleOffer(input, deps);

      await expect(analysis).rejects.toBeInstanceOf(AnalyzeOfferDomainError);
      await expect(analysis).rejects.toMatchObject({ code: "MISSING_API_KEY" });
      expect(deps.callModel).not.toHaveBeenCalled();
      expect(deps.cacheRepository.set).not.toHaveBeenCalled();
    },
  );

  it("rejects an unknown offer key without calling the model or writing to cache", async () => {
    const deps = makeDeps([offer]);

    const analysis = analyzeSingleOffer(
      { ...request, offerKey: "solidjobs:frontend", apiKey: "test-api-key" },
      deps,
    );

    await expect(analysis).rejects.toBeInstanceOf(AnalyzeOfferDomainError);
    await expect(analysis).rejects.toMatchObject({ code: "OFFER_NOT_FOUND" });
    expect(deps.callModel).not.toHaveBeenCalled();
    expect(deps.cacheRepository.set).not.toHaveBeenCalled();
  });
});

describe("getAnalysisCacheStatus", () => {
  it("separates cached analyses from uncached keys without calling the model", async () => {
    vi.mocked(callOpenRouterAnalysis).mockClear();
    const uncachedOffer: UnifiedOffer = {
      ...offer,
      externalId: "backend",
      title: "Backend Engineer",
    };
    const uncachedKey = "justjoin:backend";
    const entry = {
      ...makeCacheEntry(),
      userPrompt: "The prompt preserved in the cache.",
    };
    const { offerRepository, cacheRepository } = makeDeps(
      [offer, uncachedOffer],
      [entry],
    );

    const status = await getAnalysisCacheStatus(
      {
        offerKeys: [uncachedKey, request.offerKey],
        modelId: request.modelId,
        userPrompt: request.userPrompt,
      },
      { offerRepository, cacheRepository },
    );

    expect(status).toEqual({
      cached: {
        [request.offerKey]: {
          offerKey: request.offerKey,
          result: entry.result,
          mode: "live",
          modelId: request.modelId,
          userPrompt: entry.userPrompt,
          cached: true,
          analyzedAt: entry.createdAt,
        },
      },
      uncachedKeys: [uncachedKey],
    });
    expect(callOpenRouterAnalysis).not.toHaveBeenCalled();
    expect(cacheRepository.set).not.toHaveBeenCalled();
  });
});
