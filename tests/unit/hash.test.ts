import { describe, expect, it } from "vitest";
import {
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
  DEFAULT_OPENROUTER_MODEL_ID,
  FIXED_DECISION_SYSTEM_PROMPT,
} from "@/features/analysis/constants";
import type { UnifiedOffer } from "@/features/offers/types";
import {
  buildCanonicalOfferPayload,
  computeAnalysisCacheKey,
  computeDecisionCacheKey,
  type CanonicalOfferPayload,
} from "@/server/ai/hash";

type CacheKeyInput = Parameters<typeof computeAnalysisCacheKey>[0];

const canonicalOffer: CanonicalOfferPayload = {
  title: "Frontend Engineer",
  company: "Example Studio",
  description: "Build accessible React applications.",
  locations: ["Warsaw", "Krakow"],
  workMode: "hybrid",
  categories: ["Frontend", "Web"],
  experienceLevels: ["mid", "senior"],
  employmentTypes: ["B2B", "EMPLOYMENT"],
  salaries: [
    {
      min: 40,
      max: 55,
      currency: "EUR",
      period: "HOUR",
      employmentType: "B2B",
      taxType: "NET",
    },
  ],
  salaryMonthlyMin: 12_000,
  salaryMonthlyMax: null,
  salaryCurrency: "PLN",
  skills: [
    { name: "TypeScript", requirement: "required", level: "advanced" },
    { name: "React", requirement: "required", level: null },
  ],
  languages: [{ name: "English", level: "B2" }],
  benefits: ["Training budget"],
};

function makeInput(offerOverrides: Partial<UnifiedOffer> = {}): CacheKeyInput {
  return {
    offer: {
      ...structuredClone(canonicalOffer),
      externalId: "frontend-42",
      source: "justjoin",
      url: "https://example.com/offers/frontend-42",
      companyLogoUrl: "https://example.com/logo.png",
      isActive: true,
      publishedAt: "2026-01-01T00:00:00Z",
      expiresAt: "2026-02-01T00:00:00Z",
      updatedAt: "2026-01-02T00:00:00Z",
      scrapedAt: "2026-01-03T00:00:00Z",
      ...offerOverrides,
    },
    systemPrompt: "Evaluate the job offer against the candidate profile.",
    userPrompt: "I build React apps and prefer hybrid roles.",
    modelId: DEFAULT_OPENROUTER_MODEL_ID,
    schemaVersion: "v1",
  };
}

describe("buildCanonicalOfferPayload", () => {
  it("preserves exactly the LLM-relevant fields and excludes all offer metadata", () => {
    expect(buildCanonicalOfferPayload(makeInput().offer)).toStrictEqual(
      canonicalOffer,
    );
  });
});

describe("computeDecisionCacheKey", () => {
  const input = {
    offer: makeInput().offer,
    systemPrompt: FIXED_DECISION_SYSTEM_PROMPT,
    decisionPrompt: DEFAULT_DECISION_PROMPT,
    modelId: DEFAULT_DECISION_MODEL_ID,
    schemaVersion: "v1",
  };

  it("hashes the canonical offer deterministically and ignores metadata", () => {
    const key = computeDecisionCacheKey(input);
    const { title, skills, ...rest } = input.offer;

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(
      computeDecisionCacheKey({
        ...input,
        offer: {
          ...rest,
          skills: skills.map(({ name, requirement, level }) => ({
            level,
            requirement,
            name,
          })),
          title,
          url: "https://example.com/another-url",
        },
      }),
    ).toBe(key);
  });

  it.each([
    ["screening criteria", { decisionPrompt: "Pass Java roles." }],
    ["model", { modelId: "example/other-model" }],
    ["instructions", { systemPrompt: "Check the required stack." }],
    ["schema version", { schemaVersion: "v2" }],
    ["offer content", { offer: { ...input.offer, title: "Backend Engineer" } }],
  ])("includes changes to %s in the digest", (_, changes) => {
    expect(computeDecisionCacheKey({ ...input, ...changes })).not.toBe(
      computeDecisionCacheKey(input),
    );
  });

  it("uses a separate domain from the analysis cache with equivalent inputs", () => {
    const { decisionPrompt, ...shared } = input;

    expect(computeDecisionCacheKey(input)).not.toBe(
      computeAnalysisCacheKey({ ...shared, userPrompt: decisionPrompt }),
    );
  });
});

describe("computeAnalysisCacheKey", () => {
  it("returns a 64-character lowercase hexadecimal digest", () => {
    expect(computeAnalysisCacheKey(makeInput())).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns the same digest for identical inputs", () => {
    expect(computeAnalysisCacheKey(makeInput())).toBe(
      computeAnalysisCacheKey(makeInput()),
    );
  });

  it("returns the same digest when input, offer, and nested properties are reordered", () => {
    const input = makeInput();
    const { title, salaries, ...otherOfferFields } = input.offer;
    const reorderedOffer: UnifiedOffer = {
      ...otherOfferFields,
      salaries: salaries.map(
        ({ min, max, currency, period, employmentType, taxType }) => ({
          taxType,
          employmentType,
          period,
          currency,
          max,
          min,
        }),
      ),
      title,
    };
    const reorderedInput: CacheKeyInput = {
      schemaVersion: input.schemaVersion,
      modelId: input.modelId,
      userPrompt: input.userPrompt,
      systemPrompt: input.systemPrompt,
      offer: reorderedOffer,
    };

    expect(computeAnalysisCacheKey(reorderedInput)).toBe(
      computeAnalysisCacheKey(input),
    );
  });

  const metadataChanges: [string, Partial<UnifiedOffer>][] = [
    ["scrapedAt", { scrapedAt: "2026-01-04T00:00:00Z" }],
    ["url", { url: "https://example.com/offers/frontend-42?ref=search" }],
    ["companyLogoUrl", { companyLogoUrl: null }],
    ["expiresAt", { expiresAt: "2026-03-01T00:00:00Z" }],
    ["updatedAt", { updatedAt: "2026-01-05T00:00:00Z" }],
    ["isActive", { isActive: false }],
  ];

  it.each(metadataChanges)("ignores changes to %s", (_, changes) => {
    expect(computeAnalysisCacheKey(makeInput(changes))).toBe(
      computeAnalysisCacheKey(makeInput()),
    );
  });

  const contentChanges: [string, Partial<UnifiedOffer>][] = [
    ["title", { title: "Senior Frontend Engineer" }],
    ["description", { description: "Maintain the product design system." }],
    [
      "salaries",
      {
        salaries: canonicalOffer.salaries.map((salary) => ({
          ...salary,
          max: 60,
        })),
      },
    ],
    [
      "skills",
      {
        skills: [
          ...canonicalOffer.skills,
          { name: "CSS", requirement: "required", level: null },
        ],
      },
    ],
  ];

  it.each(contentChanges)("includes %s in the digest", (_, changes) => {
    expect(computeAnalysisCacheKey(makeInput(changes))).not.toBe(
      computeAnalysisCacheKey(makeInput()),
    );
  });

  const analysisChanges: [string, Partial<Omit<CacheKeyInput, "offer">>][] = [
    ["systemPrompt", { systemPrompt: "Focus on transferable skills." }],
    ["userPrompt", { userPrompt: "I prefer fully remote roles." }],
    ["modelId", { modelId: "openai/gpt-4.1-mini" }],
    ["schemaVersion", { schemaVersion: "v2" }],
  ];

  it.each(analysisChanges)("includes %s in the digest", (_, changes) => {
    const input = makeInput();

    expect(computeAnalysisCacheKey({ ...input, ...changes })).not.toBe(
      computeAnalysisCacheKey(input),
    );
  });
});
