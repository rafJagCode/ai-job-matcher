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
import { DEMO_DECISIONS } from "@/mocks/demo-decisions";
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
  it("restores only the per-mode shortlists in a fresh store", async () => {
    const { useAnalysisStore } =
      await import("@/features/analysis/store/analysis-store");
    const demoAnalysis = DEMO_ANALYSES[offerKey];
    const demoDecision = DEMO_DECISIONS[offerKey];
    if (!demoAnalysis || !demoDecision)
      throw new Error("Expected Demo fixtures for the offer.");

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
    state.addToQueue([offerKey]);
    state.addToQueue([secondKey], "live");
    state.startBatch([offerKey], []);
    state.setRunnerStatus("completed");
    state.setLastError("Analysis failed");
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
    state.setDemoDecision(offerKey, demoDecision);
    state.setLiveDecision(offerKey, { ...demoDecision, mode: "live" });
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
      state: { demoQueuedKeys: [offerKey], liveQueuedKeys: [secondKey] },
      version: 1,
    });

    vi.resetModules();
    const { useAnalysisStore: reloadedStore } =
      await import("@/features/analysis/store/analysis-store");

    expect(reloadedStore.persist.hasHydrated()).toBe(true);
    expect(reloadedStore.getState()).toMatchObject({
      queues: {
        demo: {
          queuedKeys: [offerKey],
          queueItems: {
            [offerKey]: { offerKey, status: "queued", error: null },
          },
          runnerStatus: "idle",
          batchTotal: 0,
          batchSucceeded: 0,
          lastError: null,
        },
        live: {
          queuedKeys: [secondKey],
          queueItems: {
            [secondKey]: { offerKey: secondKey, status: "queued", error: null },
          },
        },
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
    expect(reloadedStore.getState().demoDecisionsByKey).toEqual({});
    expect(reloadedStore.getState().liveDecisionsByKey).toEqual({});
  });

  it("discards legacy keys that have no mode", async () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ state: { queuedKeys: [offerKey] }, version: 0 }),
    );
    const { useAnalysisStore } =
      await import("@/features/analysis/store/analysis-store");

    expect(useAnalysisStore.getState().queues).toEqual(
      useAnalysisStore.getInitialState().queues,
    );
    expect(
      JSON.parse(window.localStorage.getItem(storageKey) ?? "null"),
    ).toEqual({
      state: { demoQueuedKeys: [], liveQueuedKeys: [] },
      version: 1,
    });
  });
});

describe("mode-scoped queues", () => {
  it.each(["demo", "live"] as const)(
    "isolates %s queue actions",
    async (mode) => {
      const { selectActiveQueue, useAnalysisStore } =
        await import("@/features/analysis/store/analysis-store");
      const otherMode = mode === "demo" ? "live" : "demo";
      const store = useAnalysisStore.getState();
      const emptyQueue = store.queues[otherMode];
      store.setMode(mode);
      store.addToQueue([offerKey]);
      expect(useAnalysisStore.getState().queues[otherMode]).toBe(emptyQueue);
      store.clearQueue();
      expect(useAnalysisStore.getState().queues[otherMode]).toBe(emptyQueue);

      store.addToQueue([offerKey]);
      store.startBatch([offerKey], []);
      store.setQueueItemState(offerKey, {
        offerKey,
        status: "error",
        error: "Failed",
      });
      store.setRunnerStatus("completed");
      store.setLastError("Failed");
      const originalQueue = selectActiveQueue(useAnalysisStore.getState());
      store.setMode(otherMode);
      expect(selectActiveQueue(useAnalysisStore.getState())).toBe(emptyQueue);
      store.toggleQueueKey(offerKey);
      store.addToQueue([secondKey], mode);
      store.removeFromQueue(secondKey, mode);
      expect(useAnalysisStore.getState().queues[otherMode].queuedKeys).toEqual([
        offerKey,
      ]);
      store.setMode(mode);
      expect(selectActiveQueue(useAnalysisStore.getState())).toMatchObject({
        queuedKeys: [offerKey],
        queueItems: originalQueue.queueItems,
        runnerStatus: "idle",
        batchSucceeded: 0,
        lastError: "Failed",
      });
      store.clearQueue(mode);
      expect(useAnalysisStore.getState().queues[otherMode].queuedKeys).toEqual([
        offerKey,
      ]);
    },
  );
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
      store.startBatch(remaining, [success]);
      store.setRunnerStatus("completed");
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
      const before = useAnalysisStore.getState().queues[mode].queueItems;
      store.setMode(mode === "demo" ? "live" : "demo");
      store.clearCompleted(mode);

      const kept = [...remaining, inactive];
      expect(useAnalysisStore.getState().queues[mode]).toMatchObject({
        queuedKeys: kept,
        batchTotal: 0,
        batchSucceeded: 0,
        runnerStatus: "idle",
      });
      expect(useAnalysisStore.getState().queues[mode].queueItems).toEqual(
        Object.fromEntries(kept.map((key) => [key, before[key]])),
      );
    },
  );
});

describe("clearPending", () => {
  it("keeps seven succeeded offers and synchronizes a twelve-offer batch", async () => {
    const { useAnalysisStore } =
      await import("@/features/analysis/store/analysis-store");
    const fixture = DEMO_ANALYSES[offerKey];
    if (!fixture) throw new Error("Expected a Demo fixture.");
    const keys = Array.from(
      { length: 12 },
      (_, index): OfferKey => `justjoin:batch-${index}`,
    );
    const store = useAnalysisStore.getState();
    store.addToQueue(keys);
    const items = store.startBatch(keys, []);
    for (const item of items.slice(0, 7)) {
      store.completeAnalysis(
        { ...fixture, offerKey: item.offerKey },
        item,
        true,
      );
    }
    store.setRunnerStatus("completed");
    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      batchTotal: 12,
      batchSucceeded: 7,
    });

    store.clearPending();

    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      queuedKeys: keys.slice(0, 7),
      batchTotal: 7,
      batchSucceeded: 7,
    });
  });

  it("resets progress when clearing the last pending offer", async () => {
    const { useAnalysisStore } =
      await import("@/features/analysis/store/analysis-store");
    const store = useAnalysisStore.getState();
    store.addToQueue([secondKey]);
    store.startBatch([secondKey], []);
    store.clearPending();

    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      queuedKeys: [],
      queueItems: {},
      batchTotal: 0,
      batchSucceeded: 0,
      runnerStatus: "idle",
    });
  });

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
      store.setMode(mode === "demo" ? "live" : "demo");
      store.clearPending(mode);

      const after = useAnalysisStore.getState();
      expect(after.queues[mode].queuedKeys).toEqual([running, active]);
      expect(after.queues[mode].queueItems).toEqual({
        [running]: before.queues[mode].queueItems[running],
        [active]: before.queues[mode].queueItems[active],
      });
      expect(after.demoAnalysesByKey).toBe(before.demoAnalysesByKey);
      expect(after.liveAnalysesByKey).toBe(before.liveAnalysesByKey);
      expect(getPendingQueuedKeys(after, mode)).toEqual([]);
    },
  );
});

describe("removeFromQueue", () => {
  it("updates the batch for pending and succeeded removals and resets after the last removal", async () => {
    const { useAnalysisStore } =
      await import("@/features/analysis/store/analysis-store");
    const fixture = DEMO_ANALYSES[offerKey];
    if (!fixture) throw new Error("Expected a Demo fixture.");
    const cachedKey = "justjoin:cached";
    const store = useAnalysisStore.getState();
    store.addToQueue([offerKey, secondKey, cachedKey]);
    store.setDemoAnalysis(cachedKey, { ...fixture, offerKey: cachedKey });
    const [item] = store.startBatch([offerKey, secondKey], []);
    store.completeAnalysis(fixture, item, true);

    store.removeFromQueue(secondKey);
    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      queuedKeys: [offerKey, cachedKey],
      batchTotal: 1,
      batchSucceeded: 1,
    });

    store.removeFromQueue(offerKey);
    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      queuedKeys: [cachedKey],
      batchTotal: 0,
      batchSucceeded: 0,
    });

    store.removeFromQueue(cachedKey);
    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      queuedKeys: [],
      queueItems: {},
      batchTotal: 0,
      batchSucceeded: 0,
      runnerStatus: "idle",
    });
    expect(useAnalysisStore.getState().demoAnalysesByKey[offerKey]).toBe(
      fixture,
    );
  });
});
