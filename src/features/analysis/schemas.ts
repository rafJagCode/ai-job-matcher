import { z } from "zod";
import { MAX_PROMPT_LENGTH } from "./constants";

export const AiModeSchema = z.enum(["demo", "live"]);
export const OpenRouterModelIdSchema = z.string().trim().min(1).max(200);

export const OpenRouterModelCatalogItemSchema = z.object({
  id: OpenRouterModelIdSchema,
  name: z.string().trim().min(1),
  description: z.string().nullable(),
  pricingPrompt: z.string().nullable(),
  pricingCompletion: z.string().nullable(),
});

export const OpenRouterModelsResponseSchema = z.object({
  analysisModels: z.array(OpenRouterModelCatalogItemSchema),
  decisionModels: z.array(OpenRouterModelCatalogItemSchema),
  isFallback: z.boolean(),
});

export const AnalysisOutputSchema = z.object({
  matchScore: z.number().int().min(0).max(100),
  reasoning: z.string().min(1),
  strengths: z.array(z.string().min(1)),
  gaps: z.array(z.string().min(1)),
  uncertainties: z.array(z.string().min(1)),
});

export const OfferAnalysisSchema = z.object({
  offerKey: z.string().min(1),
  result: AnalysisOutputSchema,
  mode: AiModeSchema,
  modelId: z.string().min(1),
  userPrompt: z.string().min(1).optional(),
  cached: z.boolean(),
  analyzedAt: z.string().min(1),
});

export const DecisionVerdictSchema = z.enum(["pass", "reject"]);

export const OfferDecisionSchema = z.object({
  offerKey: z.string().min(1),
  decision: DecisionVerdictSchema,
  probability: z.number().min(0).max(1),
  modelId: OpenRouterModelIdSchema,
  decisionPrompt: z.string().min(1),
  mode: AiModeSchema,
  cached: z.boolean(),
  decidedAt: z.string().min(1),
});

export const DecisionFilterSchema = z.enum([
  "all",
  "passed",
  "rejected",
  "unscreened",
]);

const PromptSchema = z.string().trim().min(1).max(MAX_PROMPT_LENGTH);

export function formatRequestValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`)
    .join("; ");
}

export const AnalyzeOfferRequestSchema = z.object({
  offerKey: z.string().min(1),
  userPrompt: PromptSchema,
  modelId: OpenRouterModelIdSchema,
});

export const AnalyzeStatusRequestSchema = z.object({
  offerKeys: z.array(z.string().min(1)).min(1).max(200),
  userPrompt: PromptSchema,
  modelId: OpenRouterModelIdSchema,
});

export const DecideOfferRequestSchema = z.object({
  offerKey: z.string().min(1),
  decisionPrompt: PromptSchema,
  modelId: OpenRouterModelIdSchema,
});

export const DecideStatusRequestSchema = z.object({
  offerKeys: z.array(z.string().min(1)).min(1).max(200),
  decisionPrompt: PromptSchema,
  modelId: OpenRouterModelIdSchema,
});
