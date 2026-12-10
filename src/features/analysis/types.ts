import type { z } from "zod";
import type {
  AiModeSchema,
  AnalysisOutputSchema,
  AnalyzeOfferRequestSchema,
  AnalyzeStatusRequestSchema,
  OfferAnalysisSchema,
  OpenRouterModelIdSchema,
} from "./schemas";

export type AiMode = z.infer<typeof AiModeSchema>;
export type OpenRouterModelId = z.infer<typeof OpenRouterModelIdSchema>;
export type AnalysisOutput = z.infer<typeof AnalysisOutputSchema>;
export type OfferAnalysis = z.infer<typeof OfferAnalysisSchema>;
export type AnalyzeOfferRequest = z.infer<typeof AnalyzeOfferRequestSchema>;
export type AnalyzeStatusRequest = z.infer<typeof AnalyzeStatusRequestSchema>;
