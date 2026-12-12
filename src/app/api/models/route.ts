import { z } from "zod";
import {
  DEFAULT_ANALYSIS_MODELS,
  DEFAULT_DECISION_MODELS,
} from "@/features/analysis/constants";
import { OpenRouterModelCatalogItemSchema } from "@/features/analysis/schemas";
import type {
  OpenRouterModelCatalogItem,
  OpenRouterModelsResponse,
} from "@/features/analysis/types";

const modelsUrl = "https://openrouter.ai/api/v1/models";
const maxDescriptionLength = 240;

const upstreamModelSchema = OpenRouterModelCatalogItemSchema.pick({
  id: true,
  name: true,
}).extend({
  description: z.string().nullish(),
  pricing: z
    .object({ prompt: z.string().nullish(), completion: z.string().nullish() })
    .nullish(),
});

const upstreamCatalogSchema = z.object({ data: z.array(z.unknown()) });

async function fetchModels(
  filter: string,
  defaults: OpenRouterModelCatalogItem[],
  signal: AbortSignal,
) {
  const response = await fetch(`${modelsUrl}?${filter}`, {
    next: { revalidate: 3600 },
    signal,
  });
  if (!response.ok) throw new Error("OpenRouter model catalog request failed.");

  const { data } = upstreamCatalogSchema.parse(await response.json());
  const models = new Map<string, OpenRouterModelCatalogItem>();
  for (const item of data) {
    const parsed = upstreamModelSchema.safeParse(item);
    if (!parsed.success) continue;

    const { id, name, description, pricing } = parsed.data;
    const summary = description?.replace(/\s+/g, " ").trim();
    models.set(id, {
      id,
      name,
      description:
        summary && summary.length > maxDescriptionLength
          ? `${summary.slice(0, maxDescriptionLength - 1).trimEnd()}…`
          : summary || null,
      pricingPrompt: pricing?.prompt ?? null,
      pricingCompletion: pricing?.completion ?? null,
    });
  }
  if (models.size === 0) throw new Error("OpenRouter model catalog is empty.");

  const priority = new Map(defaults.map(({ id }, index) => [id, index]));
  return [...models.values()].sort(
    (a, b) =>
      (priority.get(a.id) ?? defaults.length) -
      (priority.get(b.id) ?? defaults.length),
  );
}

export async function GET() {
  const signal = AbortSignal.timeout(8000);
  let catalog: OpenRouterModelsResponse;
  try {
    const [analysisModels, decisionModels] = await Promise.all([
      fetchModels(
        "supported_parameters=structured_outputs",
        DEFAULT_ANALYSIS_MODELS,
        signal,
      ),
      fetchModels(
        "output_modalities=decisions",
        DEFAULT_DECISION_MODELS,
        signal,
      ),
    ]);
    catalog = { analysisModels, decisionModels, isFallback: false };
  } catch {
    catalog = {
      analysisModels: DEFAULT_ANALYSIS_MODELS,
      decisionModels: DEFAULT_DECISION_MODELS,
      isFallback: true,
    };
  }

  return Response.json(catalog);
}
