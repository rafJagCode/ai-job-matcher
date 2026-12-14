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
  OfferDecision,
  OpenRouterModelId,
} from "../types";

export type AnalysisRunnerStatus =
  "idle" | "running" | "completed" | "cancelled";

export type DecisionRunnerState = {
  decisionStatus: AnalysisRunnerStatus;
  decisionTotal: number;
  decisionCompleted: number;
  decisionPassed: number;
  decisionFailed: number;
  decisionLastError: string | null;
  decisionNeedsKeyConfiguration: boolean;
};

const initialDecisionRunnerState: DecisionRunnerState = {
  decisionStatus: "idle",
  decisionTotal: 0,
  decisionCompleted: 0,
  decisionPassed: 0,
  decisionFailed: 0,
  decisionLastError: null,
  decisionNeedsKeyConfiguration: false,
};

const emptyBatch = {
  batchTotal: 0,
  batchSucceeded: 0,
  batchSucceededKeys: [] as OfferKey[],
};

export type AnalysisStoreState = {
  mode: AiMode;
  modelId: OpenRouterModelId;
  userPrompt: string;
  decisionModelId: OpenRouterModelId;
  decisionPrompt: string;
  queuedKeys: OfferKey[];
  queueItems: Record<string, AnalysisQueueItem>;
  decisionRunners: Record<AiMode, DecisionRunnerState>;
  /** Results from the static Demo fixtures. */
  demoAnalysesByKey: Record<string, OfferAnalysis>;
  /** Results from Live analysis and Live cache hits. */
  liveAnalysesByKey: Record<string, OfferAnalysis>;
  demoDecisionsByKey: Record<string, OfferDecision>;
  liveDecisionsByKey: Record<string, OfferDecision>;
  concurrency: number;
  isConfigOpen: boolean;
  lastOffersQuery: string;
  runnerStatus: AnalysisRunnerStatus;
  batchTotal: number;
  batchSucceeded: number;
  batchSucceededKeys: OfferKey[];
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
  clearPending: () => void;
  setLastOffersQuery: (query: string) => void;
  setConcurrency: (concurrency: number) => void;
  setConfigOpen: (open: boolean) => void;
  startBatch: (
    keys: OfferKey[],
    batchSucceededKeys: OfferKey[],
  ) => AnalysisQueueItem[];
  setRunnerStatus: (status: AnalysisRunnerStatus) => void;
  setLastError: (message: string | null) => void;
  setQueueItemState: (key: OfferKey, item: AnalysisQueueItem) => void;
  setDemoAnalysis: (key: OfferKey, analysis: OfferAnalysis) => void;
  setLiveAnalysis: (key: OfferKey, analysis: OfferAnalysis) => void;
  setManyLiveAnalyses: (analyses: Record<string, OfferAnalysis>) => void;
  replaceLiveAnalyses: (analyses: Record<string, OfferAnalysis>) => void;
  setDemoDecision: (key: OfferKey, decision: OfferDecision) => void;
  setLiveDecision: (key: OfferKey, decision: OfferDecision) => void;
  replaceLiveDecisions: (decisions: Record<string, OfferDecision>) => void;
  setDecisionRunnerState: (
    state: Partial<DecisionRunnerState>,
    targetMode?: AiMode,
  ) => void;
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

export function activeDecisions(state: AnalysisStoreState) {
  return state.mode === "demo"
    ? state.demoDecisionsByKey
    : state.liveDecisionsByKey;
}

export function isCompleted(state: AnalysisStoreState, key: OfferKey) {
  return (
    state.queueItems[key]?.status === "success" ||
    Boolean(activeAnalyses(state)[key])
  );
}

export function getPendingQueuedKeys(state: AnalysisStoreState) {
  const analyses = activeAnalyses(state);
  return state.queuedKeys.filter(
    (key) => !analyses[key] && state.queueItems[key]?.status !== "running",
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

function resetLiveDecisions(state: AnalysisStoreState) {
  return {
    liveDecisionsByKey: {},
    decisionRunners: {
      ...state.decisionRunners,
      live: initialDecisionRunnerState,
    },
  };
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
  decisionRunners: {
    demo: initialDecisionRunnerState,
    live: initialDecisionRunnerState,
  },
  demoAnalysesByKey: Object.fromEntries<OfferAnalysis>(
    INITIAL_DEMO_ANALYZED_KEYS.flatMap((key) => {
      const analysis = DEMO_ANALYSES[key];
      return analysis ? [[key, analysis]] : [];
    }),
  ),
  liveAnalysesByKey: {},
  demoDecisionsByKey: {},
  liveDecisionsByKey: {},
  concurrency: DEFAULT_ANALYSIS_CONCURRENCY,
  isConfigOpen: false,
  lastOffersQuery: "",
  runnerStatus: "idle",
  ...emptyBatch,
  lastError: null,

  setMode: (mode) =>
    set((state) =>
      state.mode === mode
        ? { lastError: null }
        : {
            mode,
            runnerStatus: "idle",
            ...emptyBatch,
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
  setDecisionModelId: (decisionModelId) =>
    set((state) =>
      state.decisionModelId === decisionModelId
        ? state
        : { decisionModelId, ...resetLiveDecisions(state) },
    ),
  setDecisionPrompt: (decisionPrompt) =>
    set((state) =>
      state.decisionPrompt === decisionPrompt
        ? state
        : { decisionPrompt, ...resetLiveDecisions(state) },
    ),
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
      if (queue.queuedKeys.length === 0) {
        return {
          ...queue,
          ...emptyBatch,
          runnerStatus: "idle",
          lastError: null,
        };
      }

      const batchSucceededKeys = state.batchSucceededKeys.filter(
        (succeededKey) => succeededKey !== key,
      );
      return {
        ...queue,
        batchTotal: Math.max(batchSucceededKeys.length, state.batchTotal - 1),
        batchSucceeded: batchSucceededKeys.length,
        batchSucceededKeys,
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
      ...emptyBatch,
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
      return {
        queuedKeys,
        queueItems,
        ...emptyBatch,
        runnerStatus:
          queuedKeys.length === 0 || state.runnerStatus !== "running"
            ? "idle"
            : "running",
      };
    }),
  clearPending: () =>
    set((state) => {
      const pendingKeys = new Set(getPendingQueuedKeys(state));
      const queueItems = { ...state.queueItems };
      for (const key of pendingKeys) delete queueItems[key];
      const queuedKeys = state.queuedKeys.filter(
        (key) => !pendingKeys.has(key),
      );
      if (queuedKeys.length === 0) {
        return { queuedKeys, queueItems, ...emptyBatch, runnerStatus: "idle" };
      }

      const batchSucceededKeys = state.batchSucceededKeys.filter(
        (key) => !pendingKeys.has(key),
      );
      return {
        queuedKeys,
        queueItems,
        ...(state.batchTotal > 0 && {
          batchTotal: queuedKeys.length,
          batchSucceeded: batchSucceededKeys.length,
          batchSucceededKeys,
        }),
      };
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
  startBatch: (keys, batchSucceededKeys) => {
    const items = createQueueItems(keys);
    set((state) => ({
      queueItems: { ...state.queueItems, ...items },
      batchTotal: batchSucceededKeys.length + keys.length,
      batchSucceeded: batchSucceededKeys.length,
      batchSucceededKeys,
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
  setDemoDecision: (key, decision) => {
    if (decision.mode !== "demo") return;
    set((state) => ({
      demoDecisionsByKey: { ...state.demoDecisionsByKey, [key]: decision },
    }));
  },
  setLiveDecision: (key, decision) => {
    if (decision.mode !== "live") return;
    set((state) => ({
      liveDecisionsByKey: { ...state.liveDecisionsByKey, [key]: decision },
    }));
  },
  replaceLiveDecisions: (decisions) =>
    set({
      liveDecisionsByKey: Object.fromEntries(
        Object.entries(decisions).filter(
          ([, decision]) => decision.mode === "live",
        ),
      ),
    }),
  setDecisionRunnerState: (patch, targetMode) =>
    set((state) => {
      const mode = targetMode ?? state.mode;
      return {
        decisionRunners: {
          ...state.decisionRunners,
          [mode]: { ...state.decisionRunners[mode], ...patch },
        },
      };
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
      const batchSucceeded = state.batchSucceeded + 1;
      return {
        [results]: { ...state[results], [key]: analysis },
        ...(success && { queueItems: { ...state.queueItems, [key]: success } }),
        ...(fromBatch &&
          success &&
          state.batchTotal > 0 && {
            batchTotal: Math.max(state.batchTotal, batchSucceeded),
            batchSucceeded,
            batchSucceededKeys: [...state.batchSucceededKeys, success.offerKey],
          }),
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
