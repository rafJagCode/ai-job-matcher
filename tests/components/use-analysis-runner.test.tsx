import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_OPENROUTER_MODEL_ID } from "@/features/analysis/constants";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import type { OfferKey } from "@/features/offers/types";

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

function successfulAnalysis(offerKey: OfferKey) {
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
    cached: false,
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
        completedCount: 0,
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

      analyze.mockImplementation(successfulAnalysis);
      await act(() => result.current.retryFailed());

      expect(result.current).toMatchObject({
        failedCount: 0,
        completedCount: 1,
        lastError: null,
      });
      expect(analyze.mock.calls.map(([key]) => key)).toEqual([
        firstKey,
        secondKey,
        firstKey,
      ]);
    },
  );

  it("keeps successful offers and resumes the in-flight and unstarted offers after cancellation", async () => {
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
      result.current.cancel();
      await batch;
    });

    expect(result.current).toMatchObject({
      status: "cancelled",
      completedCount: 1,
      failedCount: 0,
      lastError: null,
    });
    expect(useAnalysisStore.getState().queueItems).toMatchObject({
      [firstKey]: { status: "success" },
      [secondKey]: { status: "cancelled" },
      [thirdKey]: { status: "cancelled" },
    });

    analyze.mockImplementation(successfulAnalysis);
    await act(() => result.current.run());

    expect(result.current).toMatchObject({
      status: "completed",
      completedCount: 3,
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
