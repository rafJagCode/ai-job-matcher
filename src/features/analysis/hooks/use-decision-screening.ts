"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import type { OfferKey } from "@/features/offers/types";
import { useApiKey } from "../context/api-key-context";
import { runDemoOfferDecisionSimulation } from "../demo-runner";
import {
  fetchWithRateLimitRetry,
  MAX_CACHE_STATUS_KEYS,
  runWorkerPool,
} from "../runner-utils";
import { OfferDecisionSchema } from "../schemas";
import {
  activeDecisions,
  useAnalysisStore,
  type DecisionRunnerState,
} from "../store/analysis-store";
import type {
  AiMode,
  DecideOfferRequest,
  DecideStatusResponse,
  OfferDecision,
} from "../types";

export type DecisionScreeningResult = DecisionRunnerState & {
  activeDecisionsByKey: Record<string, OfferDecision>;
  runDecisionScreening: (keys: OfferKey[]) => Promise<void>;
  cancelDecisionScreening: () => void;
};

class DecisionRequestError extends Error {
  constructor(
    message: string,
    readonly needsKeyConfiguration = false,
  ) {
    super(message);
  }
}

async function requestLiveDecision(
  input: DecideOfferRequest,
  apiKey: string,
  signal: AbortSignal,
) {
  const response = await fetchWithRateLimitRetry("/api/decide", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-openrouter-api-key": apiKey,
    },
    body: JSON.stringify(input),
    signal,
  });

  if (response.status === 401 || response.status === 402) {
    const error: unknown = await response.json().catch(() => null);
    const message =
      error &&
      typeof error === "object" &&
      "error" in error &&
      typeof error.error === "string"
        ? error.error.trim()
        : null;
    const fallback =
      response.status === 402
        ? "The OpenRouter account has insufficient credits."
        : "OpenRouter rejected the API key. Check your AI configuration.";
    throw new DecisionRequestError(message || fallback, true);
  }
  if (response.status === 404)
    throw new DecisionRequestError("The requested offer was not found.");
  if (response.status === 429)
    throw new DecisionRequestError(
      "OpenRouter rate limit reached. Try again shortly.",
    );
  if (!response.ok)
    throw new DecisionRequestError("Could not complete the Live decision.");

  const decision = OfferDecisionSchema.parse(await response.json());
  if (decision.mode !== "live" || decision.offerKey !== input.offerKey)
    throw new DecisionRequestError(
      "Received an invalid Live decision response.",
    );
  return decision;
}

export function useDecisionScreening(
  activeOfferKeys: OfferKey[],
): DecisionScreeningResult {
  const { apiKey, hasApiKey } = useApiKey();
  const { mode, decisionModelId, decisionPrompt, ...progress } =
    useAnalysisStore(
      useShallow((state) => ({
        mode: state.mode,
        decisionModelId: state.decisionModelId,
        decisionPrompt: state.decisionPrompt,
        activeDecisionsByKey: activeDecisions(state),
        ...state.decisionRunners[state.mode],
      })),
    );
  const screeningRun = useRef<{
    controller: AbortController;
    mode: AiMode;
  } | null>(null);

  useEffect(() => {
    if (mode !== "live" || activeOfferKeys.length === 0) return;

    const controller = new AbortController();
    const { signal } = controller;
    const initialDecisions = useAnalysisStore.getState().liveDecisionsByKey;
    const isCurrent = () => {
      const state = useAnalysisStore.getState();
      return (
        !signal.aborted &&
        state.mode === "live" &&
        state.decisionModelId === decisionModelId &&
        state.decisionPrompt === decisionPrompt
      );
    };

    async function loadCache() {
      const cached: DecideStatusResponse["cached"] = {};
      try {
        for (
          let start = 0;
          start < activeOfferKeys.length;
          start += MAX_CACHE_STATUS_KEYS
        ) {
          if (!isCurrent()) return;
          const offerKeys = activeOfferKeys.slice(
            start,
            start + MAX_CACHE_STATUS_KEYS,
          );
          const response = await fetch("/api/decide/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              offerKeys,
              modelId: decisionModelId,
              decisionPrompt,
            }),
            signal,
          });
          if (!response.ok)
            throw new Error("Could not check the Live decision cache.");
          const result: DecideStatusResponse = await response.json();
          Object.assign(cached, result.cached);
        }

        if (!isCurrent()) return;
        const state = useAnalysisStore.getState();
        // Keep decisions that finished while the cache request was in flight.
        for (const [key, decision] of Object.entries(
          state.liveDecisionsByKey,
        )) {
          if (decision !== initialDecisions[key]) cached[key] = decision;
        }
        state.replaceLiveDecisions(cached);
      } catch {
        if (isCurrent())
          toast.error("Could not check the Live decision cache.");
      }
    }

    void loadCache();
    return () => controller.abort();
  }, [activeOfferKeys, mode, decisionModelId, decisionPrompt]);

  useEffect(() => {
    const unsubscribe = useAnalysisStore.subscribe((state, previous) => {
      if (
        state.mode !== previous.mode ||
        (state.mode === "live" &&
          (state.decisionModelId !== previous.decisionModelId ||
            state.decisionPrompt !== previous.decisionPrompt))
      ) {
        screeningRun.current?.controller.abort();
      }
    });
    return () => {
      unsubscribe();
      const run = screeningRun.current;
      if (!run) return;
      run.controller.abort();
      const state = useAnalysisStore.getState();
      if (state.decisionRunners[run.mode].decisionStatus === "running")
        state.setDecisionRunnerState({ decisionStatus: "idle" }, run.mode);
    };
  }, []);

  async function runDecisionScreening(keys: OfferKey[]) {
    const state = useAnalysisStore.getState();
    const runMode = state.mode;
    if (runMode === "live" && !hasApiKey) return;
    if (
      screeningRun.current ||
      state.decisionRunners[runMode].decisionStatus === "running"
    )
      return;

    const decisions = activeDecisions(state);
    const pending = [...new Set(keys)].filter((key) => !decisions[key]);
    if (pending.length === 0) {
      toast.info(
        keys.length
          ? "These offers have already been screened."
          : "Select offers to screen.",
      );
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    screeningRun.current = { controller, mode: runMode };
    state.setDecisionRunnerState(
      {
        decisionStatus: "running",
        decisionTotal: pending.length,
        decisionCompleted: 0,
        decisionPassed: 0,
        decisionFailed: 0,
        decisionLastError: null,
        decisionNeedsKeyConfiguration: false,
      },
      runMode,
    );

    try {
      await runWorkerPool(
        pending,
        state.concurrency,
        signal,
        async (offerKey) => {
          try {
            const decision =
              runMode === "demo"
                ? await runDemoOfferDecisionSimulation(offerKey, { signal })
                : await requestLiveDecision(
                    {
                      offerKey,
                      modelId: state.decisionModelId,
                      decisionPrompt: state.decisionPrompt,
                    },
                    apiKey,
                    signal,
                  );
            signal.throwIfAborted();
            const current = useAnalysisStore.getState();
            if (runMode === "demo") current.setDemoDecision(offerKey, decision);
            else current.setLiveDecision(offerKey, decision);

            const progress = current.decisionRunners[runMode];
            current.setDecisionRunnerState(
              {
                decisionCompleted: progress.decisionCompleted + 1,
                decisionPassed:
                  progress.decisionPassed +
                  Number(decision.decision === "pass"),
              },
              runMode,
            );
          } catch (error) {
            if (signal.aborted) return;

            const message =
              error instanceof DecisionRequestError
                ? error.message
                : `Could not complete the ${runMode === "demo" ? "Demo" : "Live"} decision.`;
            const current = useAnalysisStore.getState();
            const needsKeyConfiguration =
              error instanceof DecisionRequestError &&
              error.needsKeyConfiguration;
            current.setDecisionRunnerState(
              {
                decisionFailed:
                  current.decisionRunners[runMode].decisionFailed + 1,
                decisionLastError: message,
                decisionNeedsKeyConfiguration: needsKeyConfiguration,
              },
              runMode,
            );
            if (needsKeyConfiguration) {
              controller.abort(error);
              toast.error(message);
            }
          }
        },
      );
    } finally {
      screeningRun.current = null;
      const current = useAnalysisStore.getState();
      if (current.decisionRunners[runMode].decisionStatus === "running") {
        const interrupted =
          signal.aborted && !(signal.reason instanceof DecisionRequestError);
        current.setDecisionRunnerState(
          { decisionStatus: interrupted ? "idle" : "completed" },
          runMode,
        );
      }
    }
  }

  function cancelDecisionScreening() {
    const run = screeningRun.current;
    if (!run || run.controller.signal.aborted) return;

    run.controller.abort();
    useAnalysisStore
      .getState()
      .setDecisionRunnerState({ decisionStatus: "cancelled" }, run.mode);
  }

  return { ...progress, runDecisionScreening, cancelDecisionScreening };
}
