"use client";

import { z } from "zod";
import { create, type StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import { JobSourceSchema } from "@/features/offers/schemas";
import type { OfferKey } from "@/features/offers/types";
import {
  DEMO_ANALYSES,
  INITIAL_DEMO_ANALYZED_KEYS,
} from "@/mocks/demo-analyses";
import {
  DEFAULT_ANALYSIS_CONCURRENCY,
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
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
  decisionModelId: OpenRouterModelId;
  decisionPrompt: string;
  queuedKeys: OfferKey[];
  queueItems: Record<string, AnalysisQueueItem>;
  /** Results from the static Demo fixtures. */
  demoAnalysesByKey: Record<string, OfferAnalysis>;
  /** Results from Live analysis and Live cache hits. */
  liveAnalysesByKey: Record<string, OfferAnalysis>;
  concurrency: number;
  isConfigOpen: boolean;
  lastOffersQuery: string;
  runnerStatus: AnalysisRunnerStatus;
  batchTotal: number;
  batchSucceeded: number;
  lastError: string | null;
};

export type AnalysisStoreActions = {
  setMode: (mode: AiMode) => void;
  setModelId: (modelId: OpenRouterModelId) => void;
  setUserPrompt: (userPrompt: string) => void;
  resetUserPrompt: () => void;
  setDecisionModelId: (decisionModelId: OpenRouterModelId) => void;
  setDecisionPrompt: (decisionPrompt: string) => void;
  resetDecisionPrompt: () => void;
  addToQueue: (keys: OfferKey[]) => void;
  removeFromQueue: (key: OfferKey) => void;
  toggleQueueKey: (key: OfferKey) => void;
  clearQueue: () => void;
  clearCompleted: () => void;
  setLastOffersQuery: (query: string) => void;
  setConcurrency: (concurrency: number) => void;
  setConfigOpen: (open: boolean) => void;
  startBatch: (keys: OfferKey[], succeeded: number) => AnalysisQueueItem[];
  setRunnerStatus: (status: AnalysisRunnerStatus) => void;
  setLastError: (message: string | null) => void;
  setQueueItemState: (key: OfferKey, item: AnalysisQueueItem) => void;
  setDemoAnalysis: (key: OfferKey, analysis: OfferAnalysis) => void;
  setLiveAnalysis: (key: OfferKey, analysis: OfferAnalysis) => void;
  setManyLiveAnalyses: (analyses: Record<string, OfferAnalysis>) => void;
  replaceLiveAnalyses: (analyses: Record<string, OfferAnalysis>) => void;
  completeAnalysis: (
    analysis: OfferAnalysis,
    item: AnalysisQueueItem | undefined,
    fromBatch: boolean,
  ) => void;
};

type AnalysisStore = AnalysisStoreState & AnalysisStoreActions;

const persistedQueueSchema = z.object({
  queuedKeys: z.array(
    z.templateLiteral([JobSourceSchema, ":", z.string().min(1)]),
  ),
});

function createQueuedItem(offerKey: OfferKey): AnalysisQueueItem {
  return { offerKey, status: "queued", error: null };
}

function createQueueItems(queuedKeys: OfferKey[]) {
  return Object.fromEntries(
    queuedKeys.map((key) => [key, createQueuedItem(key)]),
  );
}

export function activeAnalyses(state: AnalysisStoreState) {
  return state.mode === "demo"
    ? state.demoAnalysesByKey
    : state.liveAnalysesByKey;
}

export function isCompleted(state: AnalysisStoreState, key: OfferKey) {
  return (
    state.queueItems[key]?.status === "success" ||
    Boolean(activeAnalyses(state)[key])
  );
}

function resetLiveResults(state: AnalysisStoreState) {
  if (state.mode !== "live") return { liveAnalysesByKey: {} };

  const queueItems = { ...state.queueItems };
  for (const key of state.queuedKeys) {
    if (queueItems[key]?.status === "success")
      queueItems[key] = createQueuedItem(key);
  }
  return { liveAnalysesByKey: {}, queueItems };
}

function withoutQueueItem(state: AnalysisStoreState, key: OfferKey) {
  const queueItems = { ...state.queueItems };
  delete queueItems[key];
  return {
    queueItems,
    queuedKeys: state.queuedKeys.filter((queuedKey) => queuedKey !== key),
  };
}

const createAnalysisState: StateCreator<AnalysisStore> = (set, get) => ({
  mode: "demo",
  modelId: DEFAULT_OPENROUTER_MODEL_ID,
  userPrompt: DEFAULT_USER_PROMPT,
  decisionModelId: DEFAULT_DECISION_MODEL_ID,
  decisionPrompt: DEFAULT_DECISION_PROMPT,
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
  isConfigOpen: false,
  lastOffersQuery: "",
  runnerStatus: "idle",
  batchTotal: 0,
  batchSucceeded: 0,
  lastError: null,

  setMode: (mode) =>
    set((state) =>
      state.mode === mode
        ? { lastError: null }
        : {
            mode,
            runnerStatus: "idle",
            batchTotal: 0,
            batchSucceeded: 0,
            lastError: null,
            queueItems: createQueueItems(state.queuedKeys),
          },
    ),
  setModelId: (modelId) =>
    set((state) =>
      state.modelId === modelId
        ? state
        : { modelId, ...resetLiveResults(state) },
    ),
  setUserPrompt: (userPrompt) =>
    set((state) =>
      state.userPrompt === userPrompt
        ? state
        : { userPrompt, ...resetLiveResults(state) },
    ),
  resetUserPrompt: () => get().setUserPrompt(DEFAULT_USER_PROMPT),
  setDecisionModelId: (decisionModelId) => set({ decisionModelId }),
  setDecisionPrompt: (decisionPrompt) => set({ decisionPrompt }),
  resetDecisionPrompt: () => get().setDecisionPrompt(DEFAULT_DECISION_PROMPT),
  addToQueue: (keys) =>
    set((state) => {
      const queuedKeys = new Set(state.queuedKeys);
      const queueItems = { ...state.queueItems };

      for (const key of keys) {
        if (queuedKeys.has(key)) continue;
        queuedKeys.add(key);
        queueItems[key] = createQueuedItem(key);
      }

      if (queuedKeys.size === state.queuedKeys.length) return state;
      return {
        queuedKeys: [...queuedKeys],
        queueItems,
        runnerStatus:
          state.runnerStatus === "completed" ? "idle" : state.runnerStatus,
      };
    }),
  removeFromQueue: (key) =>
    set((state) => {
      if (!state.queuedKeys.includes(key)) return state;

      const queue = withoutQueueItem(state, key);
      return {
        ...queue,
        ...(queue.queuedKeys.length === 0 &&
          state.runnerStatus !== "running" && {
            runnerStatus: "idle",
            batchTotal: 0,
            batchSucceeded: 0,
            lastError: null,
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
      batchTotal: 0,
      batchSucceeded: 0,
      lastError: null,
    }),
  clearCompleted: () =>
    set((state) => {
      const queueItems = { ...state.queueItems };
      const queuedKeys = state.queuedKeys.filter((key) => {
        if (!isCompleted(state, key)) return true;
        delete queueItems[key];
        return false;
      });
      if (queuedKeys.length === state.queuedKeys.length) return state;
      return { queuedKeys, queueItems };
    }),
  setLastOffersQuery: (lastOffersQuery) => set({ lastOffersQuery }),
  setConcurrency: (concurrency) =>
    set({
      concurrency: Number.isNaN(concurrency)
        ? DEFAULT_ANALYSIS_CONCURRENCY
        : Math.min(
            MAX_ANALYSIS_CONCURRENCY,
            Math.max(1, Math.trunc(concurrency)),
          ),
    }),
  setConfigOpen: (isConfigOpen) => set({ isConfigOpen }),
  startBatch: (keys, batchSucceeded) => {
    const items = createQueueItems(keys);
    set((state) => ({
      queueItems: { ...state.queueItems, ...items },
      batchTotal: batchSucceeded + keys.length,
      batchSucceeded,
      runnerStatus: "running",
      lastError: null,
    }));
    return Object.values(items);
  },
  setRunnerStatus: (runnerStatus) => set({ runnerStatus }),
  setLastError: (lastError) => set({ lastError }),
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
  replaceLiveAnalyses: (analyses) =>
    set({
      liveAnalysesByKey: Object.fromEntries(
        Object.entries(analyses).filter(
          ([, analysis]) => analysis.mode === "live",
        ),
      ),
    }),
  completeAnalysis: (analysis, item, fromBatch) =>
    set((state) => {
      if (state.mode !== analysis.mode) return state;

      const key = analysis.offerKey;
      const results =
        analysis.mode === "demo" ? "demoAnalysesByKey" : "liveAnalysesByKey";
      const success: AnalysisQueueItem | undefined =
        item && state.queueItems[key] === item
          ? { offerKey: item.offerKey, status: "success", error: null }
          : undefined;
      return {
        [results]: { ...state[results], [key]: analysis },
        ...(success && { queueItems: { ...state.queueItems, [key]: success } }),
        ...(fromBatch && { batchSucceeded: state.batchSucceeded + 1 }),
        ...(!fromBatch &&
          success &&
          state.queuedKeys.every(
            (other) => other === key || isCompleted(state, other),
          ) && {
            runnerStatus: "completed",
            lastError: null,
          }),
      };
    }),
});

/** Exposes the client-side Zustand state and analysis queue actions. */
export const useAnalysisStore = create<AnalysisStore>()(
  persist(createAnalysisState, {
    name: "ai-job-matcher-queue",
    partialize: ({ queuedKeys }) => ({ queuedKeys }),
    merge: (persistedState, currentState) => {
      const parsed = persistedQueueSchema.safeParse(persistedState);
      if (!parsed.success) return currentState;

      const queuedKeys = [...new Set(parsed.data.queuedKeys)];
      return {
        ...currentState,
        queuedKeys,
        queueItems: createQueueItems(queuedKeys),
      };
    },
  }),
);
