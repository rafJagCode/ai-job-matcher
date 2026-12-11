"use client";

import { create } from "zustand";
import type { OfferKey } from "@/features/offers/types";
import {
  DEMO_ANALYSES,
  INITIAL_DEMO_ANALYZED_KEYS,
} from "@/mocks/demo-analyses";
import {
  DEFAULT_ANALYSIS_CONCURRENCY,
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
  MAX_ANALYSIS_CONCURRENCY,
} from "../constants";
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
export const useAnalysisStore = create<
  AnalysisStoreState & AnalysisStoreActions
>((set, get) => ({
  mode: "demo",
  modelId: DEFAULT_OPENROUTER_MODEL_ID,
  userPrompt: DEFAULT_USER_PROMPT,
  queuedKeys: [],
  queueItems: {},
  demoAnalysesByKey: Object.fromEntries<OfferAnalysis>(
    INITIAL_DEMO_ANALYZED_KEYS.flatMap((key) => {
      const analysis = DEMO_ANALYSES[key];
      return analysis ? [[key, analysis]] : [];
    }),
  ),
  liveAnalysesByKey: {},
  concurrency: DEFAULT_ANALYSIS_CONCURRENCY,
  isQueueCollapsed: false,
  runnerStatus: "idle",

  setMode: (mode) =>
    set((state) =>
      state.mode === mode
        ? state
        : {
            mode,
            runnerStatus: "idle",
            queueItems: Object.fromEntries<AnalysisQueueItem>(
              state.queuedKeys.map((key) => [
                key,
                { offerKey: key, status: "queued", error: null },
              ]),
            ),
          },
    ),
  setModelId: (modelId) => set({ modelId }),
  setUserPrompt: (userPrompt) => set({ userPrompt }),
  resetUserPrompt: () => set({ userPrompt: DEFAULT_USER_PROMPT }),
  addToQueue: (keys) =>
    set((state) => {
      const queuedKeys = new Set(state.queuedKeys);
      const queueItems = { ...state.queueItems };

      for (const key of keys) {
        if (queuedKeys.has(key)) continue;
        queuedKeys.add(key);
        queueItems[key] = { offerKey: key, status: "queued", error: null };
      }

      if (queuedKeys.size === state.queuedKeys.length) return state;
      return {
        queuedKeys: [...queuedKeys],
        queueItems,
        runnerStatus: state.runnerStatus === "running" ? "running" : "idle",
      };
    }),
  removeFromQueue: (key) =>
    set((state) => {
      if (!state.queuedKeys.includes(key)) return state;

      const queueItems = { ...state.queueItems };
      delete queueItems[key];
      const queuedKeys = state.queuedKeys.filter(
        (queuedKey) => queuedKey !== key,
      );
      return {
        queuedKeys,
        queueItems,
        ...(queuedKeys.length === 0 && {
          runnerStatus: "idle",
          isQueueCollapsed: false,
        }),
      };
    }),
  toggleQueueKey: (key) => {
    const { queuedKeys, removeFromQueue, addToQueue } = get();
    if (queuedKeys.includes(key)) removeFromQueue(key);
    else addToQueue([key]);
  },
  clearQueue: () =>
    set({
      queuedKeys: [],
      queueItems: {},
      runnerStatus: "idle",
      isQueueCollapsed: false,
    }),
  setConcurrency: (concurrency) =>
    set({
      concurrency: Number.isNaN(concurrency)
        ? DEFAULT_ANALYSIS_CONCURRENCY
        : Math.min(
            MAX_ANALYSIS_CONCURRENCY,
            Math.max(1, Math.trunc(concurrency)),
          ),
    }),
  setQueueCollapsed: (isQueueCollapsed) => set({ isQueueCollapsed }),
  setRunnerStatus: (runnerStatus) => set({ runnerStatus }),
  setQueueItemState: (key, item) =>
    set((state) => {
      if (!Object.hasOwn(state.queueItems, key)) return state;
      return { queueItems: { ...state.queueItems, [key]: item } };
    }),
  setDemoAnalysis: (key, analysis) => {
    if (analysis.mode !== "demo") return;
    set((state) => ({
      demoAnalysesByKey: { ...state.demoAnalysesByKey, [key]: analysis },
    }));
  },
  setLiveAnalysis: (key, analysis) =>
    get().setManyLiveAnalyses({ [key]: analysis }),
  setManyLiveAnalyses: (analyses) => {
    const entries = Object.entries(analyses).filter(
      ([, analysis]) => analysis.mode === "live",
    );
    if (entries.length === 0) return;

    set((state) => ({
      liveAnalysesByKey: {
        ...state.liveAnalysesByKey,
        ...Object.fromEntries(entries),
      },
    }));
  },
}));
