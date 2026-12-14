import { createHash } from "node:crypto";
import { mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DECISION_SCHEMA_VERSION,
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
  FIXED_DECISION_SYSTEM_PROMPT,
} from "@/features/analysis/constants";
import { getOfferKey } from "@/features/offers/filtering";
import type { UnifiedOffer } from "@/features/offers/types";
import { DEMO_DECISIONS } from "@/mocks/demo-decisions";
import { MOCK_OFFERS } from "@/mocks/offers";
import { AnalyzeOfferDomainError } from "@/server/ai/analyze-offer";
import {
  decideSingleOffer,
  getDecisionCacheStatus,
  type DecideSingleOfferInput,
} from "@/server/ai/decide-offer";
import {
  buildCanonicalOfferPayload,
  computeDecisionCacheKey,
} from "@/server/ai/hash";
import {
  callOpenRouterDecision,
  OpenRouterError,
} from "@/server/ai/openrouter";
import {
  LocalJsonDecisionCacheRepository,
  type DecisionCacheEntry,
  type DecisionCacheRepository,
} from "@/server/repositories/decision-cache-repository";
import type { OfferRepository } from "@/server/repositories/offer-repository";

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
} satisfies DecideSingleOfferInput;

const modelResult = { decision: "pass", probability: 0.88 } satisfies Awaited<
  ReturnType<typeof callOpenRouterDecision>
>;
const modelInput = {
  apiKey: "test-api-key",
  modelId: request.modelId,
  instructions: FIXED_DECISION_SYSTEM_PROMPT,
  decisionPrompt: request.decisionPrompt,
  offerPayload: buildCanonicalOfferPayload(offer),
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

function makeDeps(
  offers: UnifiedOffer[] = [offer],
  entries: DecisionCacheEntry[] = [],
) {
  const offersByKey = new Map(offers.map((item) => [getOfferKey(item), item]));
  const entriesByKey = new Map(entries.map((entry) => [entry.cacheKey, entry]));
  const offerRepository: OfferRepository = {
    getOfferByKey: async (key) => offersByKey.get(key) ?? null,
    getAllActiveOffers: async () => offers.filter((item) => item.isActive),
    getFilterOptions: async () => {
      throw new Error("Decisions do not request filter options.");
    },
  };
  const cacheRepository = {
    get: async (key) => entriesByKey.get(key) ?? null,
    getMany: async (keys) =>
      Object.fromEntries(
        keys.flatMap((key) => {
          const entry = entriesByKey.get(key);
          return entry ? [[key, entry]] : [];
        }),
      ),
    set: vi.fn<DecisionCacheRepository["set"]>(async (entry) => {
      entriesByKey.set(entry.cacheKey, entry);
    }),
    pin: vi
      .fn<NonNullable<DecisionCacheRepository["pin"]>>()
      .mockResolvedValue(undefined),
  } satisfies DecisionCacheRepository;
  const callDecisionModel = vi
    .fn<typeof callOpenRouterDecision>()
    .mockResolvedValue(modelResult);

  return { offerRepository, cacheRepository, callDecisionModel };
}

describe("decideSingleOffer", () => {
  beforeEach(() => {
    vi.stubEnv("OWNER_KEY_HASH", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns a cache hit without an API key", async () => {
    const entry = makeCacheEntry();
    const deps = makeDeps([offer], [entry]);

    await expect(decideSingleOffer(request, deps)).resolves.toEqual({
      ...request,
      ...modelResult,
      mode: "live",
      cached: true,
      decidedAt: entry.createdAt,
    });
    expect(deps.callDecisionModel).not.toHaveBeenCalled();
    expect(deps.cacheRepository.set).not.toHaveBeenCalled();
  });

  it("requests and persists a Live decision on a cache miss", async () => {
    const deps = makeDeps();
    const signal = new AbortController().signal;
    const result = await decideSingleOffer(
      { ...request, apiKey: ` ${modelInput.apiKey} `, signal },
      deps,
    );

    expect(deps.callDecisionModel).toHaveBeenCalledExactlyOnceWith({
      ...modelInput,
      signal,
    });
    expect(result).toEqual({
      ...request,
      ...modelResult,
      mode: "live",
      cached: false,
      decidedAt: expect.any(String),
    });
    expect(deps.cacheRepository.set).toHaveBeenCalledExactlyOnceWith({
      ...makeCacheEntry(),
      createdAt: result.decidedAt,
      isPinned: false,
    });
  });

  it("pins a cache miss for the owner API key", async () => {
    const apiKey = "owner-api-key";
    vi.stubEnv(
      "OWNER_KEY_HASH",
      createHash("sha256").update(apiKey).digest("hex"),
    );
    const deps = makeDeps();

    await decideSingleOffer({ ...request, apiKey }, deps);

    expect(deps.cacheRepository.set).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        cacheKey: makeCacheEntry().cacheKey,
        isPinned: true,
      }),
    );
  });

  it("pins a previously unpinned cache hit for the owner API key", async () => {
    const apiKey = "owner-api-key";
    vi.stubEnv(
      "OWNER_KEY_HASH",
      createHash("sha256").update(apiKey).digest("hex"),
    );
    const entry = { ...makeCacheEntry(), isPinned: false };
    const deps = makeDeps([offer], [entry]);

    await expect(
      decideSingleOffer({ ...request, apiKey }, deps),
    ).resolves.toMatchObject({
      cached: true,
    });
    expect(deps.cacheRepository.pin).toHaveBeenCalledExactlyOnceWith(
      entry.cacheKey,
    );
    expect(deps.callDecisionModel).not.toHaveBeenCalled();
  });

  it.each([
    { code: "MISSING_API_KEY", input: { ...request, apiKey: " " } },
    {
      code: "OFFER_NOT_FOUND",
      input: { ...request, offerKey: "justjoin:missing" },
    },
  ])(
    "rejects a request with $code before calling the model",
    async ({ code, input }) => {
      const deps = makeDeps();

      const result = decideSingleOffer(input, deps);

      await expect(result).rejects.toBeInstanceOf(AnalyzeOfferDomainError);
      await expect(result).rejects.toMatchObject({ code });
      expect(deps.callDecisionModel).not.toHaveBeenCalled();
      expect(deps.cacheRepository.set).not.toHaveBeenCalled();
    },
  );
});

describe("getDecisionCacheStatus", () => {
  it("returns cached decisions and distinct known misses in request order", async () => {
    const entry = makeCacheEntry();
    const firstMiss = { ...offer, externalId: "design", title: "Designer" };
    const secondMiss = {
      ...offer,
      externalId: "backend",
      title: "Backend Engineer",
    };
    const firstMissKey = getOfferKey(firstMiss);
    const secondMissKey = getOfferKey(secondMiss);
    const deps = makeDeps([offer, firstMiss, secondMiss], [entry]);

    await expect(
      getDecisionCacheStatus(
        {
          offerKeys: [
            secondMissKey,
            request.offerKey,
            "justjoin:missing",
            firstMissKey,
            secondMissKey,
          ],
          decisionPrompt: request.decisionPrompt,
          modelId: request.modelId,
        },
        deps,
      ),
    ).resolves.toEqual({
      cached: {
        [request.offerKey]: {
          ...request,
          ...modelResult,
          mode: "live",
          cached: true,
          decidedAt: entry.createdAt,
        },
      },
      uncachedKeys: [secondMissKey, firstMissKey],
    });
    expect(deps.callDecisionModel).not.toHaveBeenCalled();
    expect(deps.cacheRepository.set).not.toHaveBeenCalled();
  });
});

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

      await Promise.all([
        firstRepository.pin(first.cacheKey),
        secondRepository.set({ ...first, isPinned: false }),
      ]);
      expect(await secondRepository.get(first.cacheKey)).toEqual({
        ...first,
        isPinned: true,
      });
    } finally {
      await rm(filePath, { force: true });
      await rmdir(directory);
    }
  });
});

describe("callOpenRouterDecision", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    { noul: 0.82, decision: "pass" },
    { noul: 0.5, decision: "pass" },
    { noul: 0.49, decision: "reject" },
  ])("maps a probability of $noul to $decision", async ({ noul, decision }) => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(
        Response.json({ answers: { qualify: { type: "noul", noul } } }),
      );
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;

    await expect(
      callOpenRouterDecision({ ...modelInput, signal }),
    ).resolves.toEqual({
      decision,
      probability: noul,
    });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "https://openrouter.ai/api/alpha/decisions",
      expect.objectContaining({
        method: "POST",
        signal,
        headers: expect.objectContaining({
          Authorization: `Bearer ${modelInput.apiKey}`,
        }),
        body: JSON.stringify({
          model: modelInput.modelId,
          state: {
            screening_criteria: modelInput.decisionPrompt,
            offer: modelInput.offerPayload,
          },
          questions: {
            qualify: {
              type: "noul",
              instructions: modelInput.instructions,
              criteria: {
                true: "The job role, tech stack, and core requirements match the candidate's screening criteria.",
                false:
                  "The job role, domain, tech stack, or requirements do not match the candidate's screening criteria.",
              },
            },
          },
        }),
      }),
    );
  });

  it.each([{ type: "refusal" }, { type: "noul", noul: 1.01 }])(
    "rejects an invalid $type answer",
    async (qualify) => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn<typeof globalThis.fetch>()
          .mockResolvedValue(Response.json({ answers: { qualify } })),
      );

      const result = callOpenRouterDecision(modelInput);

      await expect(result).rejects.toBeInstanceOf(OpenRouterError);
      await expect(result).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
    },
  );

  it.each([
    [401, "INVALID_API_KEY"],
    [403, "INVALID_API_KEY"],
    [402, "INSUFFICIENT_CREDITS"],
    [429, "RATE_LIMITED"],
  ])("maps upstream HTTP %i to %s", async (status, code) => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(
          new Response(null, { status, headers: { "Retry-After": "3" } }),
        ),
    );

    await expect(callOpenRouterDecision(modelInput)).rejects.toMatchObject({
      code,
      status,
      retryAfterMs: status === 429 ? 3000 : undefined,
    });
  });

  it.each([
    [new DOMException("Aborted", "AbortError"), "ABORTED"],
    [new TypeError("fetch failed"), "NETWORK_ERROR"],
  ])("maps %s to %s", async (error, code) => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof globalThis.fetch>().mockRejectedValue(error),
    );

    await expect(callOpenRouterDecision(modelInput)).rejects.toMatchObject({
      code,
    });
  });
});

it("provides a precomputed demo decision for every offer", () => {
  expect(Object.keys(DEMO_DECISIONS)).toEqual(MOCK_OFFERS.map(getOfferKey));
  for (const [offerKey, fixture] of Object.entries(DEMO_DECISIONS)) {
    expect(fixture).toMatchObject({
      offerKey,
      mode: "demo",
      modelId: "demo-simulated",
      decisionPrompt: DEFAULT_DECISION_PROMPT,
      cached: false,
    });
    const [min, max] =
      fixture.decision === "pass" ? [0.75, 0.96] : [0.08, 0.35];
    expect(fixture.probability).toBeGreaterThanOrEqual(min);
    expect(fixture.probability).toBeLessThanOrEqual(max);
  }
});
