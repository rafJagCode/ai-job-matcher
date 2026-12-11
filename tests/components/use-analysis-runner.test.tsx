import { act, cleanup, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_OPENROUTER_MODEL_ID } from "@/features/analysis/constants";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import type { OfferKey } from "@/features/offers/types";
import { getOfferKey } from "@/features/offers/filtering";
import { INITIAL_DEMO_ANALYZED_KEYS } from "@/mocks/demo-analyses";
import { MOCK_OFFERS } from "@/mocks/offers";

const firstKey = "justjoin:first";
const secondKey = "justjoin:second";
const thirdKey = "justjoin:third";
const offerKeys = [firstKey, secondKey, thirdKey] satisfies OfferKey[];

function renderLiveRunner(concurrency: number) {
  const store = useAnalysisStore.getState();
  store.setMode("live");
  store.setConcurrency(concurrency);
  store.addToQueue(offerKeys);
  return renderHook(useAnalysisRunner, { wrapper: ApiKeyProvider });
}

function mockLiveRequests(
  analyze: (
    offerKey: OfferKey,
    signal: AbortSignal,
  ) => Response | Promise<Response>,
) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      if (input === "/api/analyze/status") {
        return Response.json({ cached: {}, uncachedKeys: offerKeys });
      }

      if (
        input !== "/api/analyze" ||
        typeof init?.body !== "string" ||
        !init.signal
      ) {
        throw new Error(`Unexpected request: ${String(input)}`);
      }
      const { offerKey }: { offerKey: OfferKey } = JSON.parse(init.body);
      return analyze(offerKey, init.signal);
    });
}

function waitForAbort(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<Response>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

function successfulAnalysis(offerKey: OfferKey, cached = false) {
  return Response.json({
    offerKey,
    result: {
      matchScore: 80,
      reasoning: "Relevant experience.",
      strengths: [],
      gaps: [],
      uncertainties: [],
    },
    mode: "live",
    modelId: DEFAULT_OPENROUTER_MODEL_ID,
    cached,
    analyzedAt: "2026-01-01T12:00:00Z",
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
});

describe("useAnalysisRunner", () => {
  it("removes existing and newly simulated Demo results without making Live requests", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const [cachedKey] = INITIAL_DEMO_ANALYZED_KEYS;
    const newOffer = MOCK_OFFERS.find(
      (offer) => !INITIAL_DEMO_ANALYZED_KEYS.includes(getOfferKey(offer)),
    );
    if (!cachedKey || !newOffer) throw new Error("Expected two Demo fixtures.");
    const newKey = getOfferKey(newOffer);
    useAnalysisStore.getState().addToQueue([cachedKey, newKey]);
    const { result } = renderHook(useAnalysisRunner, {
      wrapper: ApiKeyProvider,
    });

    await act(() => result.current.run());

    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: [],
      runnerStatus: "completed",
      batchSucceeded: 2,
      batchTotal: 2,
      demoAnalysesByKey: {
        [cachedKey]: { mode: "demo" },
        [newKey]: { mode: "demo" },
      },
      liveAnalysesByKey: {},
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("removes fresh and cached successes while retaining a failed offer for retry", async () => {
    const successToast = vi.spyOn(toast, "success");
    const analyze = vi.fn((offerKey: OfferKey) => {
      if (offerKey === secondKey) return new Response(null, { status: 404 });
      return successfulAnalysis(offerKey, offerKey === firstKey);
    });
    mockLiveRequests(analyze);
    const { result } = renderLiveRunner(2);

    await act(() => result.current.run());

    expect(result.current).toMatchObject({
      status: "completed",
      batchSucceeded: 2,
      batchTotal: 3,
      failedCount: 1,
    });
    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: [secondKey],
      liveAnalysesByKey: {
        [firstKey]: { cached: true },
        [thirdKey]: { cached: false },
      },
    });
    expect(useAnalysisStore.getState().queueItems).toEqual({
      [secondKey]: {
        offerKey: secondKey,
        status: "error",
        error: "The requested offer was not found.",
      },
    });
    expect(window.localStorage.getItem("ai-job-matcher-queue")).toBe(
      JSON.stringify({ state: { queuedKeys: [secondKey] }, version: 0 }),
    );
    expect(successToast).not.toHaveBeenCalled();

    analyze.mockImplementation((key) => successfulAnalysis(key));
    await act(() => result.current.retryFailed());

    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: [],
      queueItems: {},
      runnerStatus: "completed",
      batchSucceeded: 1,
      batchTotal: 1,
    });
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Analyzed 1 offer. Queue complete!",
    );
  });

  it.each([
    [401, "INVALID_API_KEY", "OpenRouter rejected the API key."],
    [
      402,
      "INSUFFICIENT_CREDITS",
      "The OpenRouter account has insufficient credits.",
    ],
  ])(
    "reports a fatal %i response and leaves unfinished analyses idle",
    async (status, code, error) => {
      const analyze = vi.fn((offerKey: OfferKey, signal: AbortSignal) =>
        offerKey === firstKey
          ? Response.json({ code, error }, { status })
          : waitForAbort(signal),
      );
      mockLiveRequests(analyze);
      const { result } = renderLiveRunner(2);

      await act(() => result.current.run());

      expect(result.current).toMatchObject({
        failedCount: 1,
        batchSucceeded: 0,
        status: "completed",
        lastError: error,
      });
      expect(analyze.mock.calls.map(([key]) => key)).toEqual([
        firstKey,
        secondKey,
      ]);
      expect(useAnalysisStore.getState().queueItems).toMatchObject({
        [firstKey]: { status: "error", error },
        [secondKey]: { status: "idle", error: null },
        [thirdKey]: { status: "idle", error: null },
      });

      expect(useAnalysisStore.getState().queuedKeys).toEqual(offerKeys);

      analyze.mockImplementation((key) => successfulAnalysis(key));
      await act(() => result.current.retryFailed());

      expect(result.current).toMatchObject({
        failedCount: 0,
        batchSucceeded: 1,
        lastError: null,
      });
      expect(analyze.mock.calls.map(([key]) => key)).toEqual([
        firstKey,
        secondKey,
        firstKey,
      ]);
      expect(useAnalysisStore.getState().queuedKeys).toEqual([
        secondKey,
        thirdKey,
      ]);
    },
  );

  it("keeps successful results and resumes the in-flight and unstarted offers after cancellation", async () => {
    const secondRequestStarted = Promise.withResolvers<void>();
    const analyze = vi.fn((offerKey: OfferKey, signal: AbortSignal) => {
      if (offerKey !== secondKey) return successfulAnalysis(offerKey);
      secondRequestStarted.resolve();
      return waitForAbort(signal);
    });
    mockLiveRequests(analyze);
    const { result } = renderLiveRunner(1);

    await act(async () => {
      const batch = result.current.run();
      await secondRequestStarted.promise;
      expect(useAnalysisStore.getState()).toMatchObject({
        queuedKeys: [secondKey, thirdKey],
        batchSucceeded: 1,
        batchTotal: 3,
      });
      result.current.cancel();
      await batch;
    });

    expect(result.current).toMatchObject({
      status: "cancelled",
      batchSucceeded: 1,
      batchTotal: 3,
      failedCount: 0,
      lastError: null,
    });
    expect(useAnalysisStore.getState().queueItems).toEqual({
      [secondKey]: { offerKey: secondKey, status: "cancelled", error: null },
      [thirdKey]: { offerKey: thirdKey, status: "cancelled", error: null },
    });

    analyze.mockImplementation((key) => successfulAnalysis(key));
    await act(() => result.current.run());

    expect(result.current).toMatchObject({
      status: "completed",
      batchSucceeded: 3,
      batchTotal: 3,
      failedCount: 0,
      lastError: null,
    });
    expect(analyze.mock.calls.map(([key]) => key)).toEqual([
      firstKey,
      secondKey,
      secondKey,
      thirdKey,
    ]);
  });
});
