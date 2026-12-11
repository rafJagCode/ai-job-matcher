"use client";

import type { OfferKey } from "@/features/offers/types";
import type {
  AiMode,
  AnalysisQueueItem,
  OfferAnalysis,
  OpenRouterModelId,
} from "../types";

export type AnalysisRunnerStatus =
  "idle" | "running" | "completed" | "cancelled";

export type AnalysisStoreState = {
  mode: AiMode;
  modelId: OpenRouterModelId;
  userPrompt: string;
  queuedKeys: OfferKey[];
  queueItems: Record<string, AnalysisQueueItem>;
  /** Results from the static Demo fixtures. */
  demoAnalysesByKey: Record<string, OfferAnalysis>;
  /** Results from Live analysis and Live cache hits. */
  liveAnalysesByKey: Record<string, OfferAnalysis>;
  concurrency: number;
  isQueueCollapsed: boolean;
  runnerStatus: AnalysisRunnerStatus;
};

export type AnalysisStoreActions = {
  setMode: (mode: AiMode) => void;
  setModelId: (modelId: OpenRouterModelId) => void;
  setUserPrompt: (userPrompt: string) => void;
  resetUserPrompt: () => void;
  addToQueue: (keys: OfferKey[]) => void;
  removeFromQueue: (key: OfferKey) => void;
  toggleQueueKey: (key: OfferKey) => void;
  clearQueue: () => void;
  setConcurrency: (concurrency: number) => void;
  setQueueCollapsed: (collapsed: boolean) => void;
  setRunnerStatus: (status: AnalysisRunnerStatus) => void;
  setQueueItemState: (key: OfferKey, item: AnalysisQueueItem) => void;
  setDemoAnalysis: (key: OfferKey, analysis: OfferAnalysis) => void;
  setLiveAnalysis: (key: OfferKey, analysis: OfferAnalysis) => void;
  setManyLiveAnalyses: (analyses: Record<string, OfferAnalysis>) => void;
};

/** Exposes the client-side Zustand state and analysis queue actions. */
export function useAnalysisStore(): AnalysisStoreState & AnalysisStoreActions {
  throw new Error("Not implemented");
}
