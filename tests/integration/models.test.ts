import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/models/route";
import {
  DEFAULT_ANALYSIS_MODELS,
  DEFAULT_DECISION_MODELS,
} from "@/features/analysis/constants";
import { OpenRouterModelsResponseSchema } from "@/features/analysis/schemas";

const analysisUrl =
  "https://openrouter.ai/api/v1/models?supported_parameters=structured_outputs";
const decisionUrl =
  "https://openrouter.ai/api/v1/models?output_modalities=decisions";
const fallbackCatalog = {
  analysisModels: DEFAULT_ANALYSIS_MODELS,
  decisionModels: DEFAULT_DECISION_MODELS,
  isFallback: true,
};

afterEach(() => vi.restoreAllMocks());

describe("GET /api/models", () => {
  it("loads both catalogs concurrently and returns compact models with defaults first", async () => {
    const description = "OpenRouter model. ".repeat(30);
    const fetchModels = vi.spyOn(globalThis, "fetch");
    const analysis = Promise.withResolvers<Response>();
    fetchModels.mockImplementation(async (url) => {
      if (url === analysisUrl) return analysis.promise;
      if (url === decisionUrl) {
        return Response.json({
          data: [{ id: "example/decision", name: "Example Decision" }],
        });
      }
      throw new Error(`Unexpected request to ${url}`);
    });

    const pending = GET();
    analysis.resolve(
      Response.json({
        data: [
          {
            id: "example/analysis",
            name: "Example Analysis",
            description,
            pricing: {
              prompt: "0.000001",
              completion: "0.000002",
              request: "0.01",
            },
            context_length: 128000,
          },
          {
            id: "openai/gpt-4o-mini",
            name: "Current OpenAI Name",
            description: "Short\n description",
          },
          { id: "invalid-entry-without-name" },
        ],
      }),
    );
    const options = {
      next: { revalidate: 3600 },
      signal: expect.any(AbortSignal),
    };
    expect(fetchModels.mock.calls).toEqual([
      [analysisUrl, options],
      [decisionUrl, options],
    ]);

    const response = await pending;
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toEqual({
      analysisModels: [
        {
          id: "openai/gpt-4o-mini",
          name: "Current OpenAI Name",
          description: "Short description",
          pricingPrompt: null,
          pricingCompletion: null,
        },
        {
          id: "example/analysis",
          name: "Example Analysis",
          description: `${description.slice(0, 239).trimEnd()}…`,
          pricingPrompt: "0.000001",
          pricingCompletion: "0.000002",
        },
      ],
      decisionModels: [
        {
          id: "example/decision",
          name: "Example Decision",
          description: null,
          pricingPrompt: null,
          pricingCompletion: null,
        },
      ],
      isFallback: false,
    });
    expect(OpenRouterModelsResponseSchema.safeParse(result).success).toBe(true);
  });

  it("serves both fallback lists with HTTP 200 after an upstream failure", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({
          data: [{ id: "example/analysis", name: "Example Analysis" }],
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(fallbackCatalog);
  });

  it("uses an eight-second timeout for both requests and falls back on abort", async () => {
    const controller = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(controller.signal);
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_, options) =>
        new Promise((_, reject) => {
          const signal = options?.signal;
          signal?.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        }),
    );

    const pending = GET();
    expect(timeout).toHaveBeenCalledExactlyOnceWith(8000);
    controller.abort();
    const response = await pending;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(fallbackCatalog);
  });
});
