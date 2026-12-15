"use client";

import { z } from "zod";
import { create, type StateCreator, type StoreApi } from "zustand";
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
  decisionLastErrorCode: string | null;
};

const initialDecisionRunnerState: DecisionRunnerState = {
  decisionStatus: "idle",
  decisionTotal: 0,
  decisionCompleted: 0,
  decisionPassed: 0,
  decisionFailed: 0,
  decisionLastError: null,
  decisionLastErrorCode: null,
};

const emptyBatch = {
  batchTotal: 0,
  batchSucceeded: 0,
  batchSucceededKeys: [] as OfferKey[],
};

const noAnalysisError = { lastError: null, lastErrorCode: null };

export type ModeQueueState = typeof emptyBatch & {
  queuedKeys: OfferKey[];
  queueItems: Record<string, AnalysisQueueItem>;
  runnerStatus: AnalysisRunnerStatus;
  lastError: string | null;
  lastErrorCode: string | null;
};

function createQueue(queuedKeys: OfferKey[] = []): ModeQueueState {
  return {
    queuedKeys,
    queueItems: createQueueItems(queuedKeys),
    ...emptyBatch,
    runnerStatus: "idle",
    ...noAnalysisError,
  };
}

export type AnalysisStoreState = {
  mode: AiMode;
  modelId: OpenRouterModelId;
  userPrompt: string;
  decisionModelId: OpenRouterModelId;
  decisionPrompt: string;
  queues: Record<AiMode, ModeQueueState>;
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
};

export type AnalysisStoreActions = {
  setMode: (mode: AiMode) => void;
  setModelId: (modelId: OpenRouterModelId) => void;
  setUserPrompt: (userPrompt: string) => void;
  resetUserPrompt: () => void;
  setDecisionModelId: (decisionModelId: OpenRouterModelId) => void;
  setDecisionPrompt: (decisionPrompt: string) => void;
  resetDecisionPrompt: () => void;
  addToQueue: (keys: OfferKey[], targetMode?: AiMode) => void;
  removeFromQueue: (key: OfferKey, targetMode?: AiMode) => void;
  toggleQueueKey: (key: OfferKey, targetMode?: AiMode) => void;
  clearQueue: (targetMode?: AiMode) => void;
  clearCompleted: (targetMode?: AiMode) => void;
  clearPending: (targetMode?: AiMode) => void;
  setLastOffersQuery: (query: string) => void;
  setConcurrency: (concurrency: number) => void;
  setConfigOpen: (open: boolean) => void;
  startBatch: (
    keys: OfferKey[],
    batchSucceededKeys: OfferKey[],
    targetMode?: AiMode,
  ) => AnalysisQueueItem[];
  setRunnerStatus: (status: AnalysisRunnerStatus, targetMode?: AiMode) => void;
  setLastError: (
    message: string | null,
    targetMode?: AiMode,
    code?: string | null,
  ) => void;
  setQueueItemState: (
    key: OfferKey,
    item: AnalysisQueueItem,
    targetMode?: AiMode,
  ) => void;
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
    targetMode?: AiMode,
  ) => void;
};

type AnalysisStore = AnalysisStoreState & AnalysisStoreActions;

const queuedKeysSchema = z.array(
  z.templateLiteral([JobSourceSchema, ":", z.string().min(1)]),
);
const persistedQueueSchema = z.object({
  demoQueuedKeys: queuedKeysSchema,
  liveQueuedKeys: queuedKeysSchema,
});

function createQueuedItem(offerKey: OfferKey): AnalysisQueueItem {
  return { offerKey, status: "queued", error: null };
}

function createQueueItems(queuedKeys: OfferKey[]) {
  return Object.fromEntries(
    queuedKeys.map((key) => [key, createQueuedItem(key)]),
  );
}

export function selectActiveQueue(state: AnalysisStoreState): ModeQueueState {
  return state.queues[state.mode];
}

export function activeAnalyses(state: AnalysisStoreState, mode = state.mode) {
  return mode === "demo" ? state.demoAnalysesByKey : state.liveAnalysesByKey;
}

export function activeDecisions(state: AnalysisStoreState) {
  return state.mode === "demo"
    ? state.demoDecisionsByKey
    : state.liveDecisionsByKey;
}

export function isCompleted(
  state: AnalysisStoreState,
  key: OfferKey,
  mode = state.mode,
) {
  return (
    state.queues[mode].queueItems[key]?.status === "success" ||
    Boolean(activeAnalyses(state, mode)[key])
  );
}

export function getPendingQueuedKeys(
  state: AnalysisStoreState,
  mode = state.mode,
) {
  const { queuedKeys, queueItems } = state.queues[mode];
  const analyses = activeAnalyses(state, mode);
  return queuedKeys.filter(
    (key) => !analyses[key] && queueItems[key]?.status !== "running",
  );
}

function resetLiveResults(state: AnalysisStoreState) {
  const live = state.queues.live;
  const queueItems = { ...live.queueItems };
  for (const key of live.queuedKeys) {
    if (queueItems[key]?.status === "success")
      queueItems[key] = createQueuedItem(key);
  }
  return {
    liveAnalysesByKey: {},
    queues: { ...state.queues, live: { ...live, queueItems } },
  };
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

function withoutQueueItem(queue: ModeQueueState, key: OfferKey) {
  const queueItems = { ...queue.queueItems };
  delete queueItems[key];
  return {
    queueItems,
    queuedKeys: queue.queuedKeys.filter((queuedKey) => queuedKey !== key),
  };
}

function clearResolvedAnalysisError(
  queue: ModeQueueState,
  queueItems: ModeQueueState["queueItems"],
) {
  if (
    queue.lastError !== null &&
    !Object.values(queueItems).some(
      (item) => item.status === "error" && item.error === queue.lastError,
    )
  ) {
    return noAnalysisError;
  }
}

function updateQueue(
  set: StoreApi<AnalysisStore>["setState"],
  targetMode: AiMode | undefined,
  update: (
    queue: ModeQueueState,
    state: AnalysisStoreState,
    mode: AiMode,
  ) => Partial<ModeQueueState> | undefined,
) {
  set((state) => {
    const mode = targetMode ?? state.mode;
    const queue = state.queues[mode];
    const patch = update(queue, state, mode);
    if (!patch) return state;
    return { queues: { ...state.queues, [mode]: { ...queue, ...patch } } };
  });
}

const createAnalysisState: StateCreator<AnalysisStore> = (set, get) => ({
  mode: "demo",
  modelId: DEFAULT_OPENROUTER_MODEL_ID,
  userPrompt: DEFAULT_USER_PROMPT,
  decisionModelId: DEFAULT_DECISION_MODEL_ID,
  decisionPrompt: DEFAULT_DECISION_PROMPT,
  queues: { demo: createQueue(), live: createQueue() },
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
  setMode: (mode) => set({ mode }),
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
  addToQueue: (keys, targetMode) =>
    updateQueue(set, targetMode, (queue) => {
      const queuedKeys = new Set(queue.queuedKeys);
      const queueItems = { ...queue.queueItems };

      for (const key of keys) {
        if (queuedKeys.has(key)) continue;
        queuedKeys.add(key);
        queueItems[key] = createQueuedItem(key);
      }

      if (queuedKeys.size === queue.queuedKeys.length) return;
      return {
        queuedKeys: [...queuedKeys],
        queueItems,
        runnerStatus:
          queue.runnerStatus === "completed" ? "idle" : queue.runnerStatus,
      };
    }),
  removeFromQueue: (key, targetMode) =>
    updateQueue(set, targetMode, (queue) => {
      if (!queue.queuedKeys.includes(key)) return;

      const remaining = withoutQueueItem(queue, key);
      if (remaining.queuedKeys.length === 0) return createQueue();

      const batchSucceededKeys = queue.batchSucceededKeys.filter(
        (succeededKey) => succeededKey !== key,
      );
      return {
        ...remaining,
        ...clearResolvedAnalysisError(queue, remaining.queueItems),
        batchTotal: Math.max(batchSucceededKeys.length, queue.batchTotal - 1),
        batchSucceeded: batchSucceededKeys.length,
        batchSucceededKeys,
      };
    }),
  toggleQueueKey: (key, targetMode) => {
    const { mode, queues, removeFromQueue, addToQueue } = get();
    const queueMode = targetMode ?? mode;
    if (queues[queueMode].queuedKeys.includes(key))
      removeFromQueue(key, queueMode);
    else addToQueue([key], queueMode);
  },
  clearQueue: (targetMode) => updateQueue(set, targetMode, () => createQueue()),
  clearCompleted: (targetMode) =>
    updateQueue(set, targetMode, (queue, state, mode) => {
      const queueItems = { ...queue.queueItems };
      const queuedKeys = queue.queuedKeys.filter((key) => {
        if (!isCompleted(state, key, mode)) return true;
        delete queueItems[key];
        return false;
      });
      return {
        queuedKeys,
        queueItems,
        ...emptyBatch,
        runnerStatus:
          queuedKeys.length === 0 || queue.runnerStatus !== "running"
            ? "idle"
            : "running",
      };
    }),
  clearPending: (targetMode) =>
    updateQueue(set, targetMode, (queue, state, mode) => {
      const pendingKeys = new Set(getPendingQueuedKeys(state, mode));
      const queueItems = { ...queue.queueItems };
      for (const key of pendingKeys) delete queueItems[key];
      const queuedKeys = queue.queuedKeys.filter(
        (key) => !pendingKeys.has(key),
      );
      if (queuedKeys.length === 0) {
        return {
          queuedKeys,
          queueItems,
          ...emptyBatch,
          runnerStatus: "idle",
          ...noAnalysisError,
        };
      }

      const batchSucceededKeys = queue.batchSucceededKeys.filter(
        (key) => !pendingKeys.has(key),
      );
      return {
        queuedKeys,
        queueItems,
        ...clearResolvedAnalysisError(queue, queueItems),
        ...(queue.batchTotal > 0 && {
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
  startBatch: (keys, batchSucceededKeys, targetMode) => {
    const items = createQueueItems(keys);
    updateQueue(set, targetMode, (queue) => ({
      queueItems: { ...queue.queueItems, ...items },
      batchTotal: batchSucceededKeys.length + keys.length,
      batchSucceeded: batchSucceededKeys.length,
      batchSucceededKeys,
      runnerStatus: "running",
      ...noAnalysisError,
    }));
    return Object.values(items);
  },
  setRunnerStatus: (runnerStatus, targetMode) =>
    updateQueue(set, targetMode, () => ({ runnerStatus })),
  setLastError: (lastError, targetMode, code = null) =>
    updateQueue(set, targetMode, () => ({
      lastError,
      lastErrorCode: lastError === null ? null : code,
    })),
  setQueueItemState: (key, item, targetMode) =>
    updateQueue(set, targetMode, (queue) => {
      if (!Object.hasOwn(queue.queueItems, key)) return;
      return { queueItems: { ...queue.queueItems, [key]: item } };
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
  completeAnalysis: (analysis, item, fromBatch, targetMode) =>
    set((state) => {
      const mode = targetMode ?? state.mode;
      if (mode !== analysis.mode) return state;

      const queue = state.queues[mode];
      const key = analysis.offerKey;
      const results =
        mode === "demo" ? "demoAnalysesByKey" : "liveAnalysesByKey";
      const analysisUpdate = {
        [results]: { ...state[results], [key]: analysis },
      };
      if (!item || queue.queueItems[key] !== item) return analysisUpdate;

      const success: AnalysisQueueItem = {
        offerKey: item.offerKey,
        status: "success",
        error: null,
      };
      const batchSucceeded = queue.batchSucceeded + 1;
      const queueItems = { ...queue.queueItems, [key]: success };
      const updatedQueue: ModeQueueState = {
        ...queue,
        queueItems,
        ...(!fromBatch && clearResolvedAnalysisError(queue, queueItems)),
        ...(fromBatch &&
          queue.batchTotal > 0 && {
            batchTotal: Math.max(queue.batchTotal, batchSucceeded),
            batchSucceeded,
            batchSucceededKeys: [...queue.batchSucceededKeys, item.offerKey],
          }),
        ...(!fromBatch &&
          queue.queuedKeys.every(
            (other) => other === key || isCompleted(state, other, mode),
          ) && {
            runnerStatus: "completed",
            ...noAnalysisError,
          }),
      };
      return {
        ...analysisUpdate,
        queues: { ...state.queues, [mode]: updatedQueue },
      };
    }),
});

/** Exposes the client-side Zustand state and analysis queue actions. */
export const useAnalysisStore = create<AnalysisStore>()(
  persist(createAnalysisState, {
    name: "ai-job-matcher-queue",
    version: 1,
    partialize: ({ queues }) => ({
      demoQueuedKeys: queues.demo.queuedKeys,
      liveQueuedKeys: queues.live.queuedKeys,
    }),
    // Legacy keys have no mode provenance.
    migrate: () => ({ demoQueuedKeys: [], liveQueuedKeys: [] }),
    merge: (persistedState, currentState) => {
      const parsed = persistedQueueSchema.safeParse(persistedState);
      if (!parsed.success) return currentState;

      return {
        ...currentState,
        queues: {
          demo: createQueue([...new Set(parsed.data.demoQueuedKeys)]),
          live: createQueue([...new Set(parsed.data.liveQueuedKeys)]),
        },
      };
    },
  }),
);
