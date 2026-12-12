import type { z } from "zod";
import type { OfferKey } from "@/features/offers/types";
import type {
  AiModeSchema,
  AnalysisOutputSchema,
  AnalyzeOfferRequestSchema,
  AnalyzeStatusRequestSchema,
  DecideOfferRequestSchema,
  DecideStatusRequestSchema,
  DecisionFilterSchema,
  DecisionVerdictSchema,
  OfferAnalysisSchema,
  OfferDecisionSchema,
  OpenRouterModelCatalogItemSchema,
  OpenRouterModelIdSchema,
  OpenRouterModelsResponseSchema,
} from "./schemas";

export type AiMode = z.infer<typeof AiModeSchema>;
export type OpenRouterModelId = z.infer<typeof OpenRouterModelIdSchema>;
export type AnalysisOutput = z.infer<typeof AnalysisOutputSchema>;
export type OfferAnalysis = z.infer<typeof OfferAnalysisSchema>;
export type AnalyzeOfferRequest = z.infer<typeof AnalyzeOfferRequestSchema>;
export type AnalyzeStatusRequest = z.infer<typeof AnalyzeStatusRequestSchema>;

export type OpenRouterModelCatalogItem = z.infer<
  typeof OpenRouterModelCatalogItemSchema
>;
export type OpenRouterModelsResponse = z.infer<
  typeof OpenRouterModelsResponseSchema
>;
export type DecisionVerdict = z.infer<typeof DecisionVerdictSchema>;
export type OfferDecision = z.infer<typeof OfferDecisionSchema>;
export type DecisionFilter = z.infer<typeof DecisionFilterSchema>;

export type AnalysisItemStatus =
  "idle" | "queued" | "running" | "success" | "error" | "cancelled";

export type AnalysisQueueItem = {
  offerKey: OfferKey;
  status: AnalysisItemStatus;
  error: string | null;
};

export type AnalyzeStatusResponse = {
  cached: Record<string, OfferAnalysis>;
  uncachedKeys: string[];
};

export type DecideOfferRequest = z.infer<typeof DecideOfferRequestSchema>;
export type DecideStatusRequest = z.infer<typeof DecideStatusRequestSchema>;
export type DecideStatusResponse = {
  cached: Record<string, OfferDecision>;
  uncachedKeys: string[];
};
