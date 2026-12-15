import { expect, it } from "vitest";
import {
  AnalyzeOfferRequestSchema,
  AnalyzeStatusRequestSchema,
  DecideOfferRequestSchema,
  DecideStatusRequestSchema,
} from "@/features/analysis/schemas";

it.each([
  {
    schema: AnalyzeOfferRequestSchema,
    prompt: "userPrompt",
    offer: { offerKey: "justjoin:first" },
  },
  {
    schema: AnalyzeStatusRequestSchema,
    prompt: "userPrompt",
    offer: { offerKeys: ["justjoin:first"] },
  },
  {
    schema: DecideOfferRequestSchema,
    prompt: "decisionPrompt",
    offer: { offerKey: "justjoin:first" },
  },
  {
    schema: DecideStatusRequestSchema,
    prompt: "decisionPrompt",
    offer: { offerKeys: ["justjoin:first"] },
  },
])(
  "accepts 5,000 and 16,000 characters for $prompt and rejects 16,001",
  ({ schema, prompt, offer }) => {
    const request = { ...offer, modelId: "example/model" };
    for (const length of [5_000, 16_000]) {
      expect(
        schema.safeParse({ ...request, [prompt]: "a".repeat(length) }).success,
      ).toBe(true);
    }
    const result = schema.safeParse({
      ...request,
      [prompt]: "a".repeat(16_001),
    });
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        code: "too_big",
        maximum: 16_000,
        path: [prompt],
      }),
    ]);
  },
);
