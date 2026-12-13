import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "@/features/analysis/constants";
import {
  ApiKeyProvider,
  useApiKey,
} from "@/features/analysis/context/api-key-context";
import { DEMO_ANALYSES } from "@/mocks/demo-analyses";
import type { OfferKey } from "@/features/offers/types";

const storageKey = "ai-job-matcher-queue";
const offerKey =
  "justjoin:b3-consulting-poland-data-platform-developer-analyst-kafka--wroclaw-data";
const secondKey =
  "justjoin:red-global-sap-credit-management-consultant-gdansk-erp";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.resetModules();
});

describe("analysis store persistence", () => {
  it("restores only the shortlist in a fresh store", async () => {
    const { useAnalysisStore } =
      await import("@/features/analysis/store/analysis-store");
    const demoAnalysis = DEMO_ANALYSES[offerKey];
    if (!demoAnalysis)
      throw new Error("Expected a Demo fixture for the offer.");

    const apiKey = "sk-or-v1-test-key";
    const { result } = renderHook(useApiKey, { wrapper: ApiKeyProvider });
    act(() => result.current.setApiKey(apiKey));
    expect(result.current.apiKey).toBe(apiKey);

    const state = useAnalysisStore.getState();
    expect(state.isConfigOpen).toBe(false);
    state.setConfigOpen(true);
    expect(useAnalysisStore.getState().isConfigOpen).toBe(true);
    expect(state.lastOffersQuery).toBe("");
    state.setLastOffersQuery("?search=engineer&page=2");
    expect(useAnalysisStore.getState().lastOffersQuery).toBe(
      "?search=engineer&page=2",
    );
    state.addToQueue([offerKey, secondKey]);
    state.setQueueItemState(offerKey, {
      offerKey,
      status: "error",
      error: "Analysis failed",
    });
    state.setUserPrompt("Private developer profile");
    expect(state.decisionModelId).toBe(DEFAULT_DECISION_MODEL_ID);
    expect(state.decisionPrompt).toBe(DEFAULT_DECISION_PROMPT);
    state.setDecisionModelId("example/my-decision-model");
    state.setDecisionPrompt("Private screening criteria");
    expect(useAnalysisStore.getState()).toMatchObject({
      decisionModelId: "example/my-decision-model",
      decisionPrompt: "Private screening criteria",
    });
    state.resetDecisionPrompt();
    expect(useAnalysisStore.getState().decisionPrompt).toBe(
      DEFAULT_DECISION_PROMPT,
    );
    state.setDecisionPrompt("Private screening criteria");
    state.setDemoAnalysis(offerKey, demoAnalysis);
    state.setLiveAnalysis(offerKey, {
      ...demoAnalysis,
      mode: "live",
      modelId: DEFAULT_OPENROUTER_MODEL_ID,
    });
    expect(
      useAnalysisStore.getState().demoAnalysesByKey[offerKey],
    ).toBeDefined();
    expect(
      useAnalysisStore.getState().liveAnalysesByKey[offerKey],
    ).toBeDefined();

    expect(Object.keys(window.localStorage)).toEqual([storageKey]);
    expect(
      JSON.parse(window.localStorage.getItem(storageKey) ?? "null"),
    ).toEqual({
      state: { queuedKeys: [offerKey, secondKey] },
      version: 0,
    });

    vi.resetModules();
    const { useAnalysisStore: reloadedStore } =
      await import("@/features/analysis/store/analysis-store");

    expect(reloadedStore.persist.hasHydrated()).toBe(true);
    expect(reloadedStore.getState()).toMatchObject({
      queuedKeys: [offerKey, secondKey],
      queueItems: {
        [offerKey]: { offerKey, status: "queued", error: null },
        [secondKey]: { offerKey: secondKey, status: "queued", error: null },
      },
      userPrompt: DEFAULT_USER_PROMPT,
      decisionModelId: DEFAULT_DECISION_MODEL_ID,
      decisionPrompt: DEFAULT_DECISION_PROMPT,
      isConfigOpen: false,
      lastOffersQuery: "",
    });
    expect(reloadedStore.getState().demoAnalysesByKey).toEqual(
      reloadedStore.getInitialState().demoAnalysesByKey,
    );
    expect(reloadedStore.getState().liveAnalysesByKey).toEqual({});
  });
});

describe("clearCompleted", () => {
  it.each(["demo", "live"] as const)(
    "clears successes and only active %s results",
    async (mode) => {
      const { useAnalysisStore } =
        await import("@/features/analysis/store/analysis-store");
      const fixture = DEMO_ANALYSES[offerKey];
      if (!fixture) throw new Error("Expected a Demo fixture.");
      const store = useAnalysisStore.getState();
      const statuses = [
        "idle",
        "queued",
        "running",
        "cancelled",
        "error",
      ] as const;
      const remaining = statuses.map(
        (status): OfferKey => `justjoin:${status}`,
      );
      const success = "justjoin:success";
      const analyzed = "justjoin:analyzed";
      const inactive = "justjoin:inactive";
      store.setMode(mode);
      store.addToQueue([success, ...remaining, analyzed, inactive]);
      store.setQueueItemState(success, {
        offerKey: success,
        status: "success",
        error: null,
      });
      for (const status of statuses) {
        const key: OfferKey = `justjoin:${status}`;
        store.setQueueItemState(key, {
          offerKey: key,
          status,
          error: status === "error" ? "Failed" : null,
        });
      }
      const demoKey = mode === "demo" ? analyzed : inactive;
      const liveKey = mode === "live" ? analyzed : inactive;
      store.setDemoAnalysis(demoKey, { ...fixture, offerKey: demoKey });
      store.setLiveAnalysis(liveKey, {
        ...fixture,
        offerKey: liveKey,
        mode: "live",
        modelId: DEFAULT_OPENROUTER_MODEL_ID,
      });
      const before = useAnalysisStore.getState().queueItems;
      store.clearCompleted();

      const kept = [...remaining, inactive];
      expect(useAnalysisStore.getState().queuedKeys).toEqual(kept);
      expect(useAnalysisStore.getState().queueItems).toEqual(
        Object.fromEntries(kept.map((key) => [key, before[key]])),
      );
    },
  );
});

describe("clearPending", () => {
  it.each(["demo", "live"] as const)(
    "keeps running items and offers analyzed in %s mode",
    async (mode) => {
      const { getPendingQueuedKeys, useAnalysisStore } =
        await import("@/features/analysis/store/analysis-store");
      const fixture = DEMO_ANALYSES[offerKey];
      if (!fixture) throw new Error("Expected a Demo fixture.");

      const store = useAnalysisStore.getState();
      const running = "justjoin:running";
      const demoAnalyzed = "justjoin:demo-analyzed";
      const liveAnalyzed = "justjoin:live-analyzed";
      const active = mode === "demo" ? demoAnalyzed : liveAnalyzed;
      const inactive = mode === "demo" ? liveAnalyzed : demoAnalyzed;
      const pendingStatuses = [
        "idle",
        "queued",
        "cancelled",
        "error",
        "success",
      ] as const;
      const pending = pendingStatuses.map<OfferKey>(
        (status) => `justjoin:${status}`,
      );

      store.setMode(mode);
      store.addToQueue([...pending, running, demoAnalyzed, liveAnalyzed]);
      for (const status of pendingStatuses) {
        const key: OfferKey = `justjoin:${status}`;
        store.setQueueItemState(key, {
          offerKey: key,
          status,
          error: status === "error" ? "Failed" : null,
        });
      }
      store.setQueueItemState(running, {
        offerKey: running,
        status: "running",
        error: null,
      });
      store.setDemoAnalysis(demoAnalyzed, {
        ...fixture,
        offerKey: demoAnalyzed,
      });
      store.setLiveAnalysis(liveAnalyzed, {
        ...fixture,
        offerKey: liveAnalyzed,
        mode: "live",
        modelId: DEFAULT_OPENROUTER_MODEL_ID,
      });

      const before = useAnalysisStore.getState();
      expect(getPendingQueuedKeys(before)).toEqual([...pending, inactive]);
      store.clearPending();

      const after = useAnalysisStore.getState();
      expect(after.queuedKeys).toEqual([running, active]);
      expect(after.queueItems).toEqual({
        [running]: before.queueItems[running],
        [active]: before.queueItems[active],
      });
      expect(after.demoAnalysesByKey).toBe(before.demoAnalysesByKey);
      expect(after.liveAnalysesByKey).toBe(before.liveAnalysesByKey);
      expect(getPendingQueuedKeys(after)).toEqual([]);
    },
  );
});
