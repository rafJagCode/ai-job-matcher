import type { z } from "zod";
import type { OfferKey } from "@/features/offers/types";
import type {
  AiModeSchema,
  AnalysisOutputSchema,
  AnalyzeOfferRequestSchema,
  AnalyzeStatusRequestSchema,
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

export type OpenRouterModelOption = {
  id: OpenRouterModelId;
  label: string;
  description: string;
};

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
