import { z } from "zod";
import { OPENROUTER_MODEL_IDS } from "./constants";

export const AiModeSchema = z.enum(["demo", "live"]);
export const OpenRouterModelIdSchema = z.enum(OPENROUTER_MODEL_IDS);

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
  cached: z.boolean(),
  analyzedAt: z.string().min(1),
});

const UserPromptSchema = z.string().trim().min(1).max(4000);

export const AnalyzeOfferRequestSchema = z.object({
  offerKey: z.string().min(1),
  userPrompt: UserPromptSchema,
  modelId: OpenRouterModelIdSchema,
});

export const AnalyzeStatusRequestSchema = z.object({
  offerKeys: z.array(z.string().min(1)).min(1).max(200),
  userPrompt: UserPromptSchema,
  modelId: OpenRouterModelIdSchema,
});
