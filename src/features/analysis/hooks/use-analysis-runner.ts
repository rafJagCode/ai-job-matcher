"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import type { OfferKey } from "@/features/offers/types";
import { MAX_ANALYSIS_CONCURRENCY } from "../constants";
import { useApiKey } from "../context/api-key-context";
import { runDemoOfferSimulation } from "../demo-runner";
import { OfferAnalysisSchema } from "../schemas";
import {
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

export type UseAnalysisRunnerResult = {
  run: () => Promise<void>;
  cancel: () => void;
  retryFailed: () => Promise<void>;
  refreshCacheStatus: () => Promise<void>;
  analyzeSingle: (offerKey: OfferKey) => Promise<void>;
  isCheckingCache: boolean;
  cachedCount: number;
  toAnalyzeCount: number;
  completedCount: number;
  failedCount: number;
  totalCount: number;
  status: AnalysisRunnerStatus;
};

const CACHE_CHECK_DELAY_MS = 250;
const MAX_CACHE_STATUS_KEYS = 200;
const RATE_LIMIT_RETRY_DELAY_MS = 1000;

type CacheStatusInput = Pick<
  AnalysisStoreState,
  "queuedKeys" | "modelId" | "userPrompt"
>;
type CachePreview = CacheStatusInput & {
  cachedCount: number;
  toAnalyzeCount: number;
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

function retryDelay(retryAfter: string | null): number {
  if (!retryAfter) return RATE_LIMIT_RETRY_DELAY_MS;

  const delay = /^\d+$/.test(retryAfter)
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  return Number.isFinite(delay)
    ? Math.max(0, delay)
    : RATE_LIMIT_RETRY_DELAY_MS;
}

function waitForRetry(delay: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delay);

    function onAbort() {
      clearTimeout(timer);
      reject(signal.reason);
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function requestLiveAnalysis(
  input: AnalyzeOfferRequest,
  apiKey: string | undefined,
  signal: AbortSignal,
) {
  const request: RequestInit = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey === undefined ? {} : { "x-openrouter-api-key": apiKey }),
    },
    body: JSON.stringify(input),
    signal,
  };

  let response = await fetch("/api/analyze", request);
  if (response.status === 429) {
    await waitForRetry(retryDelay(response.headers.get("Retry-After")), signal);
    signal.throwIfAborted();
    response = await fetch("/api/analyze", request);
  }

  switch (response.status) {
    case 401: {
      const error: unknown = await response.json().catch(() => null);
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
      throw new AnalysisRequestError(
        "OpenRouter rejected the API key. Check your AI configuration.",
        true,
      );
    }
    case 402:
      throw new AnalysisRequestError(
        "The OpenRouter account has insufficient credits.",
        true,
      );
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
  item: AnalysisQueueItem,
  status: AnalysisQueueItem["status"],
  error: string | null = null,
) {
  const state = useAnalysisStore.getState();
  if (state.queueItems[item.offerKey] !== item) return;

  const updated = { ...item, status, error };
  state.setQueueItemState(item.offerKey, updated);
  return updated;
}

function isSameCacheInput(first: CacheStatusInput, second: CacheStatusInput) {
  return (
    first.queuedKeys === second.queuedKeys &&
    first.modelId === second.modelId &&
    first.userPrompt === second.userPrompt
  );
}

async function requestCacheStatus(
  { queuedKeys, modelId, userPrompt }: CacheStatusInput,
  signal: AbortSignal,
): Promise<AnalyzeStatusResponse> {
  const cached: AnalyzeStatusResponse["cached"] = {};
  const uncachedKeys: string[] = [];

  for (
    let start = 0;
    start < queuedKeys.length;
    start += MAX_CACHE_STATUS_KEYS
  ) {
    signal.throwIfAborted();
    const offerKeys = queuedKeys.slice(start, start + MAX_CACHE_STATUS_KEYS);
    const response = await fetch("/api/analyze/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerKeys, modelId, userPrompt }),
      signal,
    });
    if (!response.ok)
      throw new Error("Could not check the Live analysis cache.");

    const result: AnalyzeStatusResponse = await response.json();
    Object.assign(cached, result.cached);
    uncachedKeys.push(...result.uncachedKeys);
  }

  return { cached, uncachedKeys };
}

/**
 * Exposes analysis actions and queue progress for the active mode. Demo runs
 * use precomputed fixtures. Live runs check the cache and send the in-memory
 * API key in request headers when model execution is needed.
 */
export function useAnalysisRunner(): UseAnalysisRunnerResult {
  const { apiKey, hasApiKey } = useApiKey();
  const {
    mode,
    queuedKeys,
    queueItems,
    modelId,
    userPrompt,
    demoAnalysesByKey,
    status,
  } = useAnalysisStore(
    useShallow((state) => ({
      mode: state.mode,
      queuedKeys: state.queuedKeys,
      queueItems: state.queueItems,
      modelId: state.modelId,
      userPrompt: state.userPrompt,
      demoAnalysesByKey: state.demoAnalysesByKey,
      status: state.runnerStatus,
    })),
  );
  const abortController = useRef<AbortController | null>(null);
  const cacheController = useRef<AbortController | null>(null);
  const cacheTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cachePreview, setCachePreview] = useState<CachePreview | null>(null);

  const refreshCacheStatus = useCallback(async () => {
    if (cacheTimer.current !== null) clearTimeout(cacheTimer.current);
    cacheTimer.current = null;
    cacheController.current?.abort();

    const { mode, queuedKeys, modelId, userPrompt, setManyLiveAnalyses } =
      useAnalysisStore.getState();
    if (mode === "demo" || queuedKeys.length === 0) return;

    const controller = new AbortController();
    cacheController.current = controller;
    const input = { queuedKeys, modelId, userPrompt };
    const fallback = {
      ...input,
      cachedCount: 0,
      toAnalyzeCount: queuedKeys.length,
    };
    const isCurrent = () => {
      const state = useAnalysisStore.getState();
      return (
        !controller.signal.aborted &&
        state.mode === "live" &&
        isSameCacheInput(input, state)
      );
    };

    setCachePreview({ ...fallback, isCheckingCache: true });
    try {
      const { cached, uncachedKeys } = await requestCacheStatus(
        input,
        controller.signal,
      );
      if (!isCurrent()) return;

      setManyLiveAnalyses(cached);
      setCachePreview({
        ...input,
        cachedCount: Object.keys(cached).length,
        toAnalyzeCount: uncachedKeys.length,
        isCheckingCache: false,
      });
    } catch {
      if (!isCurrent()) return;
      setCachePreview({ ...fallback, isCheckingCache: false });
      toast.error("Could not check the Live analysis cache.");
    } finally {
      if (cacheController.current === controller)
        cacheController.current = null;
    }
  }, []);

  useEffect(() => {
    if (mode === "live" && queuedKeys.length > 0) {
      cacheTimer.current = setTimeout(
        () => void refreshCacheStatus(),
        CACHE_CHECK_DELAY_MS,
      );
    }

    return () => {
      if (cacheTimer.current !== null) clearTimeout(cacheTimer.current);
      cacheTimer.current = null;
      cacheController.current?.abort();
    };
  }, [mode, queuedKeys, modelId, userPrompt, refreshCacheStatus]);

  const cancel = useCallback(() => abortController.current?.abort(), []);
  useEffect(() => {
    const unsubscribe = useAnalysisStore.subscribe((state, previous) => {
      if (
        state.mode !== previous.mode ||
        (state.runnerStatus === "idle" && previous.runnerStatus === "running")
      ) {
        cancel();
      }
    });
    return () => {
      unsubscribe();
      cancel();
    };
  }, [cancel]);

  async function analyzeOffer(
    offerKey: OfferKey,
    state: ReturnType<typeof useAnalysisStore.getState>,
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    if (state.mode === "demo") {
      if (state.demoAnalysesByKey[offerKey]) return;
      const analysis = await runDemoOfferSimulation(offerKey, { signal });
      signal.throwIfAborted();
      state.setDemoAnalysis(offerKey, analysis);
    } else {
      const { modelId, userPrompt } = state;
      const analysis = await requestLiveAnalysis(
        { offerKey, modelId, userPrompt },
        hasApiKey ? apiKey : undefined,
        signal,
      );
      signal.throwIfAborted();
      state.setLiveAnalysis(offerKey, analysis);
    }
  }

  async function runBatch(onlyFailed: boolean) {
    const state = useAnalysisStore.getState();
    if (abortController.current || state.runnerStatus === "running") return;

    const keys = state.queuedKeys.filter(
      (key) => !onlyFailed || state.queueItems[key]?.status === "error",
    );
    if (keys.length === 0) return;

    const controller = new AbortController();
    const { signal } = controller;
    abortController.current = controller;
    state.setRunnerStatus("running");
    const items = keys.flatMap((offerKey) => {
      const alreadyAnalyzed =
        state.mode === "demo" && state.demoAnalysesByKey[offerKey];
      const item: AnalysisQueueItem = {
        offerKey,
        status: alreadyAnalyzed ? "success" : "queued",
        error: null,
      };
      state.setQueueItemState(offerKey, item);
      return alreadyAnalyzed ? [] : [item];
    });
    let nextIndex = 0;

    async function worker() {
      while (!signal.aborted) {
        const item = items[nextIndex++];
        if (!item) return;

        const runningItem = updateQueueItem(item, "running");
        if (!runningItem) continue;

        try {
          await analyzeOffer(item.offerKey, state, signal);
          updateQueueItem(runningItem, "success");
        } catch (error) {
          if (signal.aborted) {
            updateQueueItem(runningItem, "cancelled");
            return;
          }

          const message = analysisErrorMessage(error, state.mode);
          updateQueueItem(runningItem, "error", message);
          if (error instanceof AnalysisRequestError && error.stopsBatch) {
            controller.abort();
            toast.error(message);
          }
        }
      }
    }

    const concurrency = Math.min(
      MAX_ANALYSIS_CONCURRENCY,
      Math.max(1, state.concurrency),
    );
    try {
      await Promise.all(
        Array.from({ length: Math.min(concurrency, items.length) }, worker),
      );
    } finally {
      if (signal.aborted) {
        for (const item of items) updateQueueItem(item, "cancelled");
      }
      abortController.current = null;
      const current = useAnalysisStore.getState();
      if (current.runnerStatus === "running") {
        const hasPendingItems = current.queuedKeys.some(
          (key) => current.queueItems[key]?.status === "queued",
        );
        current.setRunnerStatus(
          hasPendingItems ? "idle" : signal.aborted ? "cancelled" : "completed",
        );
      }
    }
  }

  async function analyzeSingle(offerKey: OfferKey) {
    const state = useAnalysisStore.getState();
    if (abortController.current || state.runnerStatus === "running") {
      toast.error(
        "Wait for the current analysis to finish or cancel it first.",
      );
      return;
    }

    const controller = new AbortController();
    abortController.current = controller;
    const queuedItem = state.queueItems[offerKey];
    const runningItem = queuedItem && updateQueueItem(queuedItem, "running");
    try {
      await analyzeOffer(offerKey, state, controller.signal);
      if (runningItem) updateQueueItem(runningItem, "success");
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = analysisErrorMessage(error, state.mode);
        if (runningItem) updateQueueItem(runningItem, "error", message);
        toast.error(message);
      }
    } finally {
      abortController.current = null;
    }
  }

  const totalCount = queuedKeys.length;
  const livePreview =
    cachePreview &&
    isSameCacheInput(cachePreview, { queuedKeys, modelId, userPrompt })
      ? cachePreview
      : null;
  const cachedCount =
    mode === "demo"
      ? queuedKeys.filter((key) => demoAnalysesByKey[key]).length
      : (livePreview?.cachedCount ?? 0);
  const toAnalyzeCount =
    mode === "live" && livePreview
      ? livePreview.toAnalyzeCount
      : totalCount - cachedCount;
  const failedCount = queuedKeys.filter(
    (key) => queueItems[key]?.status === "error",
  ).length;
  const completedCount =
    failedCount +
    queuedKeys.filter((key) => queueItems[key]?.status === "success").length;

  return {
    run: () => runBatch(false),
    cancel,
    retryFailed: () => runBatch(true),
    refreshCacheStatus,
    analyzeSingle,
    isCheckingCache:
      mode === "live" &&
      totalCount > 0 &&
      (livePreview?.isCheckingCache ?? true),
    cachedCount,
    toAnalyzeCount,
    completedCount,
    failedCount,
    totalCount,
    status,
  };
}
