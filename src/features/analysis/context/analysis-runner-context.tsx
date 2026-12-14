"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { useOffersLookup } from "@/features/offers/hooks/use-offers";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";
import { useApiKey } from "./api-key-context";
import { runDemoOfferSimulation } from "../demo-runner";
import {
  useDecisionScreening,
  type DecisionScreeningResult,
} from "../hooks/use-decision-screening";
import {
  fetchWithRateLimitRetry,
  MAX_CACHE_STATUS_KEYS,
  runWorkerPool,
} from "../runner-utils";
import { OfferAnalysisSchema } from "../schemas";
import {
  activeAnalyses,
  isCompleted,
  selectActiveQueue,
  useAnalysisStore,
  type AnalysisRunnerStatus,
  type AnalysisStoreState,
} from "../store/analysis-store";
import type {
  AiMode,
  AnalysisQueueItem,
  AnalyzeOfferRequest,
  AnalyzeStatusResponse,
} from "../types";

export type UseAnalysisRunnerResult = DecisionScreeningResult & {
  offersByKey: Record<string, UnifiedOffer>;
  isLoadingOffers: boolean;
  run: () => Promise<void>;
  cancel: () => void;
  retryFailed: () => Promise<void>;
  refreshCacheStatus: () => Promise<void>;
  analyzeSingle: (offerKey: OfferKey) => Promise<void>;
  isCheckingCache: boolean;
  cachedKeys: ReadonlySet<string>;
  cachedCount: number;
  completedCount: number;
  toAnalyzeCount: number;
  batchSucceeded: number;
  batchTotal: number;
  failedCount: number;
  status: AnalysisRunnerStatus;
  lastError: string | null;
};

export const AnalysisRunnerContext =
  createContext<UseAnalysisRunnerResult | null>(null);

export function AnalysisRunnerProvider({ children }: { children: ReactNode }) {
  const { apiKey } = useApiKey();
  const keyWasConfigured = useRef(false);
  const mode = useAnalysisStore((state) => state.mode);
  const { offersByKey, isLoadingOffers } = useOffersLookup(mode);
  const activeOfferKeys = useMemo(
    () => Object.keys(offersByKey) as OfferKey[],
    [offersByKey],
  );
  const runner = useRunnerController(activeOfferKeys);
  const decisionScreening = useDecisionScreening(activeOfferKeys);

  useEffect(() => {
    if (!apiKey && !keyWasConfigured.current) return;
    keyWasConfigured.current = Boolean(apiKey);

    const state = useAnalysisStore.getState();
    const live = state.queues.live;
    const { lastError, queueItems } = live;
    const { decisionStatus } = state.decisionRunners.live;
    if (lastError !== null) {
      // Return offers blocked by the previous key to the pending queue.
      const updatedItems = { ...queueItems };
      for (const item of Object.values(queueItems)) {
        if (item.status === "error" && item.error === lastError) {
          updatedItems[item.offerKey] = {
            ...item,
            status: "idle",
            error: null,
          };
        }
      }
      useAnalysisStore.setState({
        queues: {
          ...state.queues,
          live: { ...live, queueItems: updatedItems, lastError: null },
        },
      });
    }

    state.setDecisionRunnerState(
      {
        decisionLastError: null,
        decisionFailed: 0,
        decisionNeedsKeyConfiguration: false,
        ...(decisionStatus !== "running" && {
          decisionStatus: "idle",
          decisionTotal: 0,
          decisionCompleted: 0,
          decisionPassed: 0,
        }),
      },
      "live",
    );
  }, [apiKey]);

  return (
    <AnalysisRunnerContext.Provider
      value={{ ...runner, ...decisionScreening, offersByKey, isLoadingOffers }}
    >
      {children}
    </AnalysisRunnerContext.Provider>
  );
}

type CacheConfiguration = Pick<AnalysisStoreState, "modelId" | "userPrompt">;
type CacheStatusInput = CacheConfiguration & { offerKeys: OfferKey[] };
type CachePreview = CacheStatusInput & {
  isCheckingCache: boolean;
};

class AnalysisRequestError extends Error {
  constructor(
    message: string,
    readonly stopsBatch = false,
  ) {
    super(message);
  }
}

async function requestLiveAnalysis(
  input: AnalyzeOfferRequest,
  apiKey: string | undefined,
  signal: AbortSignal,
) {
  const response = await fetchWithRateLimitRetry("/api/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey === undefined ? {} : { "x-openrouter-api-key": apiKey }),
    },
    body: JSON.stringify(input),
    signal,
  });

  switch (response.status) {
    case 401:
    case 402: {
      const error: unknown = await response.json().catch(() => null);
      if (response.status === 401) {
        const code =
          error && typeof error === "object" && "code" in error
            ? error.code
            : null;
        if (
          code === "MISSING_API_KEY" ||
          (code !== "INVALID_API_KEY" && apiKey === undefined)
        ) {
          throw new AnalysisRequestError(
            "Add an OpenRouter API key to analyze this offer.",
          );
        }
      }

      const message =
        error &&
        typeof error === "object" &&
        "error" in error &&
        typeof error.error === "string"
          ? error.error.trim()
          : null;
      const fallback =
        response.status === 401
          ? "OpenRouter rejected the API key. Check your AI configuration."
          : "The OpenRouter account has insufficient credits.";
      throw new AnalysisRequestError(message || fallback, true);
    }
    case 404:
      throw new AnalysisRequestError("The requested offer was not found.");
    case 429:
      throw new AnalysisRequestError(
        "OpenRouter rate limit reached. Try again shortly.",
      );
  }

  if (!response.ok)
    throw new AnalysisRequestError("Could not complete the Live analysis.");

  const analysis = OfferAnalysisSchema.parse(await response.json());
  if (analysis.mode !== "live" || analysis.offerKey !== input.offerKey) {
    throw new AnalysisRequestError(
      "Received an invalid Live analysis response.",
    );
  }
  return analysis;
}

function analysisErrorMessage(error: unknown, mode: AiMode): string {
  if (error instanceof AnalysisRequestError) return error.message;
  return mode === "demo"
    ? "Could not complete the Demo analysis."
    : "Could not complete the Live analysis.";
}

function updateQueueItem(
  mode: AiMode,
  item: AnalysisQueueItem,
  status: AnalysisQueueItem["status"],
  error: string | null = null,
) {
  const state = useAnalysisStore.getState();
  if (state.queues[mode].queueItems[item.offerKey] !== item) return;

  const updated = { ...item, status, error };
  state.setQueueItemState(item.offerKey, updated, mode);
  return updated;
}

function isSameCacheInput(first: CacheStatusInput, second: CacheStatusInput) {
  return (
    first.offerKeys === second.offerKeys &&
    isSameCacheConfiguration(first, second)
  );
}

function isSameCacheConfiguration(
  first: CacheConfiguration,
  second: CacheConfiguration,
) {
  return (
    first.modelId === second.modelId && first.userPrompt === second.userPrompt
  );
}

async function requestCacheStatus(
  { offerKeys, modelId, userPrompt }: CacheStatusInput,
  signal: AbortSignal,
): Promise<AnalyzeStatusResponse["cached"]> {
  const cached: AnalyzeStatusResponse["cached"] = {};

  for (
    let start = 0;
    start < offerKeys.length;
    start += MAX_CACHE_STATUS_KEYS
  ) {
    signal.throwIfAborted();
    const batch = offerKeys.slice(start, start + MAX_CACHE_STATUS_KEYS);
    const response = await fetch("/api/analyze/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerKeys: batch, modelId, userPrompt }),
      signal,
    });
    if (!response.ok)
      throw new Error("Could not check the Live analysis cache.");

    const result: AnalyzeStatusResponse = await response.json();
    Object.assign(cached, result.cached);
  }

  return cached;
}

/**
 * Exposes analysis actions and queue progress for the active mode. Demo runs
 * use precomputed fixtures. Live runs check the cache and send the in-memory
 * API key in request headers when model execution is needed.
 */
function useRunnerController(activeOfferKeys: OfferKey[]) {
  const { apiKey, hasApiKey } = useApiKey();
  const { mode, queue, modelId, userPrompt, analysesByKey, completedCount } =
    useAnalysisStore(
      useShallow((state) => ({
        mode: state.mode,
        queue: selectActiveQueue(state),
        modelId: state.modelId,
        userPrompt: state.userPrompt,
        analysesByKey: activeAnalyses(state),
        completedCount: selectActiveQueue(state).queuedKeys.filter((key) =>
          isCompleted(state, key),
        ).length,
      })),
    );
  const {
    queuedKeys,
    queueItems,
    runnerStatus,
    lastError,
    batchTotal,
    batchSucceeded,
  } = queue;
  const abortController = useRef<AbortController | null>(null);
  const userCancelledRef = useRef(false);
  const cacheController = useRef<AbortController | null>(null);
  const cacheTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cachePreview, setCachePreview] = useState<CachePreview | null>(null);
  const shouldCheckCache = mode === "live" && activeOfferKeys.length > 0;

  const refreshCacheStatus = useCallback(async () => {
    if (cacheTimer.current !== null) clearTimeout(cacheTimer.current);
    cacheTimer.current = null;
    cacheController.current?.abort();

    const state = useAnalysisStore.getState();
    const { mode, modelId, userPrompt } = state;
    if (mode === "demo" || activeOfferKeys.length === 0) return;

    const controller = new AbortController();
    cacheController.current = controller;
    const input = { offerKeys: activeOfferKeys, modelId, userPrompt };
    const isCurrent = () => {
      const state = useAnalysisStore.getState();
      return (
        !controller.signal.aborted &&
        state.mode === "live" &&
        isSameCacheConfiguration(input, state)
      );
    };

    setCachePreview({ ...input, isCheckingCache: true });
    try {
      let cached: AnalyzeStatusResponse["cached"];
      let previousAnalyses: AnalysisStoreState["liveAnalysesByKey"];
      // Recheck if a Live analysis finished after the server read the cache.
      do {
        previousAnalyses = useAnalysisStore.getState().liveAnalysesByKey;
        cached = await requestCacheStatus(input, controller.signal);
        if (!isCurrent()) return;
      } while (
        previousAnalyses !== useAnalysisStore.getState().liveAnalysesByKey
      );

      state.replaceLiveAnalyses(cached);
      setCachePreview({ ...input, isCheckingCache: false });
    } catch {
      if (!isCurrent()) return;
      setCachePreview({ ...input, isCheckingCache: false });
      toast.error("Could not check the Live analysis cache.");
    } finally {
      if (cacheController.current === controller)
        cacheController.current = null;
    }
  }, [activeOfferKeys]);

  useEffect(() => {
    if (shouldCheckCache) {
      cacheTimer.current = setTimeout(() => void refreshCacheStatus(), 0);
    }

    return () => {
      if (cacheTimer.current !== null) clearTimeout(cacheTimer.current);
      cacheTimer.current = null;
      cacheController.current?.abort();
    };
  }, [modelId, userPrompt, refreshCacheStatus, shouldCheckCache]);

  const cancel = useCallback(() => {
    const controller = abortController.current;
    if (!controller || controller.signal.aborted) return;

    userCancelledRef.current = true;
    controller.abort();
  }, []);

  useEffect(() => {
    const unsubscribe = useAnalysisStore.subscribe((state, previous) => {
      if (
        state.mode !== previous.mode ||
        (state.mode === "live" && !isSameCacheConfiguration(state, previous)) ||
        (selectActiveQueue(state).runnerStatus === "idle" &&
          selectActiveQueue(previous).runnerStatus === "running")
      ) {
        abortController.current?.abort();
      }
    });
    return () => {
      unsubscribe();
      abortController.current?.abort();
    };
  }, []);

  async function analyzeOffer(
    offerKey: OfferKey,
    state: ReturnType<typeof useAnalysisStore.getState>,
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    if (state.mode === "demo") {
      const existing = state.demoAnalysesByKey[offerKey];
      if (existing) return existing;

      const analysis = await runDemoOfferSimulation(offerKey, { signal });
      return {
        ...analysis,
        userPrompt:
          analysis.userPrompt ??
          (state.userPrompt.trim() ? state.userPrompt : undefined),
      };
    }

    const { modelId, userPrompt } = state;
    return requestLiveAnalysis(
      { offerKey, modelId, userPrompt },
      hasApiKey ? apiKey : undefined,
      signal,
    );
  }

  async function runBatch(onlyFailed: boolean) {
    const state = useAnalysisStore.getState();
    const runMode = state.mode;
    const queue = state.queues[runMode];
    if (abortController.current || queue.runnerStatus === "running") return;

    const wasCancelled = queue.runnerStatus === "cancelled";
    const results = activeAnalyses(state, runMode);
    const keys = queue.queuedKeys.filter(
      (key) =>
        !results[key] &&
        (!onlyFailed || queue.queueItems[key]?.status === "error"),
    );
    if (keys.length === 0) return;

    const controller = new AbortController();
    const { signal } = controller;
    abortController.current = controller;
    userCancelledRef.current = false;
    const succeededKeys =
      wasCancelled && !onlyFailed
        ? queue.batchSucceededKeys.filter((key) => Boolean(results[key]))
        : [];
    const items = state.startBatch(keys, succeededKeys, runMode);
    try {
      await runWorkerPool(items, state.concurrency, signal, async (item) => {
        const runningItem = updateQueueItem(runMode, item, "running");
        if (!runningItem) return;

        try {
          const analysis = await analyzeOffer(item.offerKey, state, signal);
          signal.throwIfAborted();
          state.completeAnalysis(analysis, runningItem, true, runMode);
        } catch (error) {
          if (signal.aborted) return;

          const message = analysisErrorMessage(error, runMode);
          updateQueueItem(runMode, runningItem, "error", message);
          if (error instanceof AnalysisRequestError && error.stopsBatch) {
            controller.abort(error);
            state.setLastError(message, runMode);
            toast.error(message);
          }
        }
      });
    } finally {
      abortController.current = null;
      const current = useAnalysisStore.getState();
      const queue = current.queues[runMode];
      if (queue.runnerStatus === "running") {
        if (signal.aborted) {
          const userCancelled = userCancelledRef.current;
          const pendingStatus = userCancelled ? "cancelled" : "idle";
          const queueItems = { ...queue.queueItems };
          for (const key of queue.queuedKeys) {
            const item = queueItems[key];
            if (
              !isCompleted(current, key, runMode) &&
              (item?.status === "queued" || item?.status === "running")
            ) {
              queueItems[key] = { ...item, status: pendingStatus, error: null };
            }
          }
          useAnalysisStore.setState({
            queues: {
              ...current.queues,
              [runMode]: {
                ...queue,
                queueItems,
                runnerStatus: userCancelled
                  ? "cancelled"
                  : signal.reason instanceof AnalysisRequestError
                    ? "completed"
                    : "idle",
              },
            },
          });
        } else if (
          queue.queuedKeys.every((key) => isCompleted(current, key, runMode))
        ) {
          current.setRunnerStatus("completed", runMode);
          if (queue.batchSucceeded > 0) {
            const count = queue.batchSucceeded;
            toast.success(
              `Analyzed ${count} ${count === 1 ? "offer" : "offers"}. Queue complete!`,
            );
          }
        } else {
          const hasPendingItems = queue.queuedKeys.some((key) => {
            if (isCompleted(current, key, runMode)) return false;
            const status = queue.queueItems[key]?.status;
            return (
              status === "queued" || status === "idle" || status === "cancelled"
            );
          });
          current.setRunnerStatus(
            hasPendingItems
              ? wasCancelled
                ? "cancelled"
                : "idle"
              : "completed",
            runMode,
          );
        }
      }
    }
  }

  async function analyzeSingle(offerKey: OfferKey) {
    const state = useAnalysisStore.getState();
    const runMode = state.mode;
    const queue = state.queues[runMode];
    if (abortController.current || queue.runnerStatus === "running") {
      toast.error(
        "Wait for the current analysis to finish or cancel it first.",
      );
      return;
    }

    const controller = new AbortController();
    abortController.current = controller;
    const queuedItem = queue.queueItems[offerKey];
    const runningItem =
      queuedItem && updateQueueItem(runMode, queuedItem, "running");
    try {
      const analysis = await analyzeOffer(offerKey, state, controller.signal);
      controller.signal.throwIfAborted();
      state.completeAnalysis(analysis, runningItem, false, runMode);
      const currentQueue = useAnalysisStore.getState().queues[runMode];
      if (
        runningItem &&
        currentQueue.queueItems[offerKey]?.status === "success" &&
        currentQueue.runnerStatus === "completed"
      )
        toast.success("Analyzed 1 offer. Queue complete!");
    } catch (error) {
      if (controller.signal.aborted) {
        if (runningItem && queuedItem)
          updateQueueItem(
            runMode,
            runningItem,
            queuedItem.status,
            queuedItem.error,
          );
      } else {
        const message = analysisErrorMessage(error, runMode);
        if (runningItem)
          updateQueueItem(runMode, runningItem, "error", message);
        toast.error(message);
      }
    } finally {
      abortController.current = null;
    }
  }

  const cachedKeys = new Set(
    queuedKeys.filter((key) => Boolean(analysesByKey[key])),
  );
  const failedCount = queuedKeys.filter(
    (key) => queueItems[key]?.status === "error",
  ).length;
  return {
    run: () => runBatch(false),
    cancel,
    retryFailed: () => runBatch(true),
    refreshCacheStatus,
    analyzeSingle,
    isCheckingCache:
      shouldCheckCache &&
      (!cachePreview ||
        !isSameCacheInput(cachePreview, {
          offerKeys: activeOfferKeys,
          modelId,
          userPrompt,
        }) ||
        cachePreview.isCheckingCache),
    cachedKeys,
    cachedCount: cachedKeys.size,
    completedCount,
    toAnalyzeCount: queuedKeys.length - cachedKeys.size,
    batchSucceeded,
    batchTotal,
    failedCount,
    status: runnerStatus,
    lastError,
  };
}
