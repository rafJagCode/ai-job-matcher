import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "@/features/analysis/constants";
import { AnalysisRunnerProvider } from "@/features/analysis/context/analysis-runner-context";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import type { OfferAnalysis } from "@/features/analysis/types";
import type { OfferKey } from "@/features/offers/types";
import { getOfferKey } from "@/features/offers/filtering";
import { INITIAL_DEMO_ANALYZED_KEYS } from "@/mocks/demo-analyses";
import { MOCK_OFFERS } from "@/mocks/offers";

const firstKey = "justjoin:first";
const secondKey = "justjoin:second";
const thirdKey = "justjoin:third";
const offerKeys = [firstKey, secondKey, thirdKey] satisfies OfferKey[];

function offersResponse(keys: OfferKey[] = offerKeys) {
  const [offer] = MOCK_OFFERS;
  if (!offer) throw new Error("Expected an offer fixture.");
  return Response.json({
    items: keys.map((key) => ({
      ...offer,
      source: "justjoin",
      externalId: key.slice("justjoin:".length),
    })),
  });
}

function createHarness() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <ApiKeyProvider>
          <AnalysisRunnerProvider>{children}</AnalysisRunnerProvider>
        </ApiKeyProvider>
      </QueryClientProvider>
    );
  }
  return { client, wrapper: Wrapper };
}

async function renderLiveRunner(concurrency: number) {
  const store = useAnalysisStore.getState();
  store.setMode("live");
  store.setConcurrency(concurrency);
  store.addToQueue(offerKeys);
  const runner = renderHook(useAnalysisRunner, createHarness());
  await waitFor(() => {
    expect(runner.result.current.isLoadingOffers).toBe(false);
    expect(runner.result.current.isCheckingCache).toBe(false);
  });
  return runner;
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
      if (input === "/api/offers?all=true") return offersResponse();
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

function liveAnalysis(offerKey: OfferKey, cached = false): OfferAnalysis {
  return {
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
  };
}

function successfulAnalysis(offerKey: OfferKey, cached = false) {
  return Response.json(liveAnalysis(offerKey, cached));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
});

describe("useAnalysisRunner", () => {
  it("loads Live cache hits without a key or queue and replaces them for each configuration", async () => {
    const first = liveAnalysis(firstKey, true);
    const nextModelId = "openai/gpt-4.1-mini";
    const second = { ...liveAnalysis(secondKey, true), modelId: nextModelId };
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(offersResponse())
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }))
      .mockResolvedValueOnce(Response.json({ cached: { [secondKey]: second } }))
      .mockResolvedValueOnce(Response.json({ cached: {} }));
    const store = useAnalysisStore.getState();
    const { result } = renderHook(
      () => useAnalysisRunner([thirdKey]),
      createHarness(),
    );
    expect(result.current.isLoadingOffers).toBe(true);
    await waitFor(() =>
      expect(Object.keys(result.current.offersByKey)).toEqual(offerKeys),
    );
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "/api/offers?all=true",
      expect.anything(),
    );

    act(() => store.setMode("live"));
    await waitFor(() =>
      expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
        [firstKey]: first,
      }),
    );
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/analyze/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        offerKeys,
        modelId: DEFAULT_OPENROUTER_MODEL_ID,
        userPrompt: DEFAULT_USER_PROMPT,
      }),
      signal: expect.any(AbortSignal),
    });
    expect(useAnalysisStore.getState().queuedKeys).toEqual([]);

    act(() => store.addToQueue(offerKeys));
    expect(result.current.cachedKeys).toEqual(new Set([firstKey]));
    expect(result.current).toMatchObject({
      cachedCount: 1,
      completedCount: 1,
      toAnalyzeCount: 2,
    });

    act(() => store.setModelId(nextModelId));
    expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({});
    await waitFor(() =>
      expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
        [secondKey]: second,
      }),
    );
    expect(result.current.cachedKeys).toEqual(new Set([secondKey]));
    expect(result.current).toMatchObject({ cachedCount: 1, toAnalyzeCount: 2 });

    const nextPrompt = "Prefer backend infrastructure roles.";
    act(() => store.setUserPrompt(nextPrompt));
    expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({});
    await waitFor(() => expect(result.current.isCheckingCache).toBe(false));
    expect(
      fetch.mock.calls
        .slice(1)
        .map(([input, init]) => [input, JSON.parse(String(init?.body))]),
    ).toEqual([
      [
        "/api/analyze/status",
        {
          offerKeys,
          modelId: DEFAULT_OPENROUTER_MODEL_ID,
          userPrompt: DEFAULT_USER_PROMPT,
        },
      ],
      [
        "/api/analyze/status",
        { offerKeys, modelId: nextModelId, userPrompt: DEFAULT_USER_PROMPT },
      ],
      [
        "/api/analyze/status",
        { offerKeys, modelId: nextModelId, userPrompt: nextPrompt },
      ],
    ]);
    expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({});
    expect(result.current).toMatchObject({
      cachedCount: 0,
      completedCount: 0,
      toAnalyzeCount: 3,
    });
  });

  it("merges 200-offer cache batches and ignores a late response for a previous offer list", async () => {
    const pending = Promise.withResolvers<Response>();
    const first = liveAnalysis(firstKey, true);
    const second = liveAnalysis(secondKey, true);
    const previous = liveAnalysis(thirdKey, true);
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(offersResponse([thirdKey]))
      .mockReturnValueOnce(pending.promise);
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.setLiveAnalysis(thirdKey, previous);
    const harness = createHarness();
    renderHook(useAnalysisRunner, harness);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const oldSignal = fetch.mock.calls[1]?.[1]?.signal;

    const keys: OfferKey[] = [
      firstKey,
      ...Array.from(
        { length: 199 },
        (_, index): OfferKey => `justjoin:offer-${index}`,
      ),
      secondKey,
    ];
    fetch
      .mockResolvedValueOnce(offersResponse(keys))
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }))
      .mockResolvedValueOnce(
        Response.json({ cached: { [secondKey]: second } }),
      );
    await act(() =>
      harness.client.invalidateQueries({ queryKey: ["offers", "lookup"] }),
    );
    await waitFor(() => expect(oldSignal?.aborted).toBe(true));
    await waitFor(() =>
      expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
        [firstKey]: first,
        [secondKey]: second,
      }),
    );
    expect(
      fetch.mock.calls
        .slice(3)
        .map(([, init]) => JSON.parse(String(init?.body)).offerKeys),
    ).toEqual([keys.slice(0, 200), [secondKey]]);

    await act(async () => {
      pending.resolve(Response.json({ cached: { [thirdKey]: previous } }));
      await pending.promise;
    });
    expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
      [firstKey]: first,
      [secondKey]: second,
    });
  });

  it("rechecks a cache snapshot taken before a Live analysis finished", async () => {
    const pending = Promise.withResolvers<Response>();
    const first = liveAnalysis(firstKey, true);
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(offersResponse([firstKey]))
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(successfulAnalysis(firstKey))
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }));
    useAnalysisStore.getState().setMode("live");
    useAnalysisStore.getState().addToQueue([firstKey]);
    const { result } = renderHook(useAnalysisRunner, createHarness());
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));

    await act(() => result.current.analyzeSingle(firstKey));
    expect(useAnalysisStore.getState().queueItems[firstKey]?.status).toBe(
      "success",
    );
    expect(result.current.completedCount).toBe(1);
    expect(
      useAnalysisStore.getState().liveAnalysesByKey[firstKey],
    ).toMatchObject({
      cached: false,
    });

    await act(async () => {
      pending.resolve(Response.json({ cached: {} }));
      await pending.promise;
    });
    await waitFor(() =>
      expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
        [firstKey]: first,
      }),
    );
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/api/offers?all=true",
      "/api/analyze/status",
      "/api/analyze",
      "/api/analyze/status",
    ]);
  });

  it("skips existing Demo results and retains simulated successes until cleared", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ items: MOCK_OFFERS }));
    const [cachedKey] = INITIAL_DEMO_ANALYZED_KEYS;
    const newOffer = MOCK_OFFERS.find(
      (offer) => !INITIAL_DEMO_ANALYZED_KEYS.includes(getOfferKey(offer)),
    );
    if (!cachedKey || !newOffer) throw new Error("Expected two Demo fixtures.");
    const newKey = getOfferKey(newOffer);
    useAnalysisStore.getState().addToQueue([cachedKey, newKey]);
    const { result } = renderHook(useAnalysisRunner, createHarness());
    await waitFor(() => expect(result.current.isLoadingOffers).toBe(false));

    await act(() => result.current.run());

    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: [cachedKey, newKey],
      queueItems: {
        [newKey]: { offerKey: newKey, status: "success", error: null },
      },
      runnerStatus: "completed",
      batchSucceeded: 1,
      batchTotal: 1,
      demoAnalysesByKey: {
        [cachedKey]: { mode: "demo" },
        [newKey]: { mode: "demo", userPrompt: DEFAULT_USER_PROMPT },
      },
      liveAnalysesByKey: {},
    });
    expect(result.current.completedCount).toBe(2);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "/api/offers?all=true",
      expect.anything(),
    );
    act(() => useAnalysisStore.getState().clearCompleted());
    expect(result.current.completedCount).toBe(0);
    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: [],
      queueItems: {},
    });
  });

  it("retains fresh and cached successes while retrying only failed offers", async () => {
    const successToast = vi.spyOn(toast, "success");
    const analyze = vi.fn((offerKey: OfferKey) => {
      if (offerKey === secondKey) return new Response(null, { status: 404 });
      return successfulAnalysis(offerKey, offerKey === firstKey);
    });
    mockLiveRequests(analyze);
    const { result } = await renderLiveRunner(2);

    await act(() => result.current.run());

    expect(result.current).toMatchObject({
      status: "completed",
      batchSucceeded: 2,
      completedCount: 2,
      batchTotal: 3,
      failedCount: 1,
    });
    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: offerKeys,
      liveAnalysesByKey: {
        [firstKey]: { cached: true },
        [thirdKey]: { cached: false },
      },
    });
    expect(useAnalysisStore.getState().queueItems).toEqual({
      [firstKey]: { offerKey: firstKey, status: "success", error: null },
      [thirdKey]: { offerKey: thirdKey, status: "success", error: null },
      [secondKey]: {
        offerKey: secondKey,
        status: "error",
        error: "The requested offer was not found.",
      },
    });
    expect(window.localStorage.getItem("ai-job-matcher-queue")).toBe(
      JSON.stringify({ state: { queuedKeys: offerKeys }, version: 0 }),
    );
    expect(successToast).not.toHaveBeenCalled();

    analyze.mockImplementation((key) => successfulAnalysis(key));
    await act(() => result.current.retryFailed());

    expect(useAnalysisStore.getState()).toMatchObject({
      queuedKeys: offerKeys,
      queueItems: { [secondKey]: { status: "success", error: null } },
      runnerStatus: "completed",
      batchSucceeded: 1,
      batchTotal: 1,
    });
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Analyzed 1 offer. Queue complete!",
    );
    expect(result.current.completedCount).toBe(3);
    await act(() => result.current.run());
    expect(analyze.mock.calls.map(([key]) => key)).toEqual([
      ...offerKeys,
      secondKey,
    ]);
    act(() => useAnalysisStore.getState().clearCompleted());
    expect(useAnalysisStore.getState().queuedKeys).toEqual([]);
    expect(useAnalysisStore.getState().queueItems).toEqual({});
  });

  it("reruns retained offers for a new Live prompt or model", async () => {
    const analyze = vi.fn((key: OfferKey) => successfulAnalysis(key));
    mockLiveRequests(analyze);
    const { result } = await renderLiveRunner(1);
    const store = useAnalysisStore.getState();
    await act(() => result.current.run());
    for (const change of [
      () => store.setUserPrompt("Focus on backend work."),
      () => store.setModelId("openai/gpt-4.1-mini"),
    ]) {
      act(change);
      await waitFor(() => expect(result.current.isCheckingCache).toBe(false));
      expect(result.current.completedCount).toBe(0);
      act(() => store.clearCompleted());
      expect(useAnalysisStore.getState().queuedKeys).toEqual(offerKeys);
      await act(() => result.current.run());
      expect(result.current.completedCount).toBe(3);
    }
    expect(analyze.mock.calls.map(([key]) => key)).toEqual([
      ...offerKeys,
      ...offerKeys,
      ...offerKeys,
    ]);
  });

  it("keeps a batch running when the page consuming the runner remounts", async () => {
    const pending = Promise.withResolvers<Response>();
    const fetch = mockLiveRequests(() => pending.promise);
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.addToQueue([firstKey]);
    function Page() {
      const { run, status, isCheckingCache, isLoadingOffers } =
        useAnalysisRunner();
      return (
        <button
          disabled={isLoadingOffers || isCheckingCache}
          onClick={() => void run()}
        >
          {status}
        </button>
      );
    }
    const { rerender } = render(<Page key="first" />, createHarness());
    await waitFor(() => expect(screen.getByRole("button")).toBeEnabled());
    act(() => screen.getByRole("button").click());
    rerender(<Page key="second" />);
    expect(screen.getByRole("button")).toHaveTextContent("running");
    await act(async () => {
      pending.resolve(successfulAnalysis(firstKey));
      await pending.promise;
    });
    expect(screen.getByRole("button")).toHaveTextContent("completed");
    expect(useAnalysisStore.getState().queueItems[firstKey]?.status).toBe(
      "success",
    );
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/api/offers?all=true",
      "/api/analyze/status",
      "/api/analyze",
    ]);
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
      const { result } = await renderLiveRunner(2);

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
      expect(useAnalysisStore.getState().queuedKeys).toEqual(offerKeys);
      expect(useAnalysisStore.getState().queueItems[firstKey]?.status).toBe(
        "success",
      );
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
    const { result } = await renderLiveRunner(1);

    await act(async () => {
      const batch = result.current.run();
      await secondRequestStarted.promise;
      expect(useAnalysisStore.getState()).toMatchObject({
        queuedKeys: offerKeys,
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
      [firstKey]: { offerKey: firstKey, status: "success", error: null },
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
