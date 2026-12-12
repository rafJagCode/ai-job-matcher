import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "@/features/analysis/constants";
import {
  ApiKeyProvider,
  useApiKey,
} from "@/features/analysis/context/api-key-context";
import { DEMO_ANALYSES } from "@/mocks/demo-analyses";

const storageKey = "ai-job-matcher-queue";
const offerKey =
  "justjoin:b3-consulting-poland-data-platform-developer-analyst-kafka--wroclaw-data";
const secondKey =
  "justjoin:red-global-sap-credit-management-consultant-gdansk-erp";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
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
      lastOffersQuery: "",
    });
    expect(reloadedStore.getState().demoAnalysesByKey).toEqual(
      reloadedStore.getInitialState().demoAnalysesByKey,
    );
    expect(reloadedStore.getState().liveAnalysesByKey).toEqual({});
  });
});
