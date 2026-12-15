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
  DEFAULT_DECISION_MODEL_ID,
  DEFAULT_DECISION_PROMPT,
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "@/features/analysis/constants";
import { AnalysisRunnerProvider } from "@/features/analysis/context/analysis-runner-context";
import {
  ApiKeyProvider,
  useApiKey,
} from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
import type { OfferKey } from "@/features/offers/types";
import { getOfferKey } from "@/features/offers/filtering";
import { INITIAL_DEMO_ANALYZED_KEYS } from "@/mocks/demo-analyses";
import { DEMO_DECISIONS } from "@/mocks/demo-decisions";
import { MOCK_OFFERS } from "@/mocks/offers";

const firstKey = "justjoin:first";
const secondKey = "justjoin:second";
const thirdKey = "justjoin:third";
const offerKeys = [firstKey, secondKey, thirdKey] satisfies OfferKey[];
const demoOffersUrl = "/api/offers?all=true&mode=demo";
const liveOffersUrl = "/api/offers?all=true&mode=live";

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

function useRunnerAndApiKey() {
  return { runner: useAnalysisRunner(), key: useApiKey() };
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
  decide: (
    offerKey: OfferKey,
    signal: AbortSignal,
  ) => Response | Promise<Response> = (key) => Response.json(liveDecision(key)),
  cachedDecisions: Record<string, OfferDecision> = {},
) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      if (input === liveOffersUrl) return offersResponse();
      if (input === demoOffersUrl) return Response.json({ items: MOCK_OFFERS });
      if (input === "/api/decide/status") {
        return Response.json({
          cached: cachedDecisions,
          uncachedKeys: offerKeys,
        });
      }
      if (input === "/api/analyze/status") {
        return Response.json({ cached: {}, uncachedKeys: offerKeys });
      }

      if (
        (input !== "/api/analyze" && input !== "/api/decide") ||
        typeof init?.body !== "string" ||
        !init.signal
      ) {
        throw new Error(`Unexpected request: ${String(input)}`);
      }
      const { offerKey }: { offerKey: OfferKey } = JSON.parse(init.body);
      return input === "/api/analyze"
        ? analyze(offerKey, init.signal)
        : decide(offerKey, init.signal);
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

function liveDecision(offerKey: OfferKey, cached = false): OfferDecision {
  return {
    offerKey,
    decision: "pass",
    probability: 0.8,
    mode: "live",
    modelId: DEFAULT_DECISION_MODEL_ID,
    decisionPrompt: DEFAULT_DECISION_PROMPT,
    cached,
    decidedAt: "2026-01-01T12:00:00Z",
  };
}

function mockAnalysisCacheRequests() {
  const analysisStatus = vi.fn<(init?: RequestInit) => Promise<Response>>();
  const offers = vi.fn(() => Promise.resolve(offersResponse()));
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      if (input === liveOffersUrl) return offers();
      if (input === demoOffersUrl) return Response.json({ items: MOCK_OFFERS });
      if (input === "/api/analyze/status") return analysisStatus(init);
      if (input === "/api/decide/status") return Response.json({ cached: {} });
      if (input === "/api/analyze") return successfulAnalysis(firstKey);
      throw new Error(`Unexpected request: ${String(input)}`);
    });
  return { fetch, offers, analysisStatus };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
});

describe("useAnalysisRunner", () => {
  it("loads the Live decision cache without a key and ignores stale decision configurations", async () => {
    const nextModelId = "google/next-decision-model";
    const nextPrompt = "Pass frontend platform work.";
    const first = liveDecision(firstKey, true);
    const second = {
      ...liveDecision(secondKey, true),
      modelId: nextModelId,
      decisionPrompt: nextPrompt,
    };
    const stale = Promise.withResolvers<Response>();
    const status = vi
      .fn<(init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }))
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(
        Response.json({ cached: { [secondKey]: second } }),
      );
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (input === liveOffersUrl) return offersResponse();
      if (input === demoOffersUrl) return Response.json({ items: MOCK_OFFERS });
      if (input === "/api/analyze/status") return Response.json({ cached: {} });
      if (input === "/api/decide/status") return status(init);
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    const store = useAnalysisStore.getState();
    const { result } = renderHook(useAnalysisRunner, createHarness());
    await waitFor(() => expect(result.current.isLoadingOffers).toBe(false));
    expect(status).not.toHaveBeenCalled();

    act(() => store.setMode("live"));
    await waitFor(() =>
      expect(result.current.activeDecisionsByKey).toEqual({
        [firstKey]: first,
      }),
    );

    act(() => store.setDecisionModelId(nextModelId));
    expect(result.current.activeDecisionsByKey).toEqual({});
    await waitFor(() => expect(status).toHaveBeenCalledTimes(2));
    const oldSignal = status.mock.calls[1]?.[0]?.signal;

    act(() => store.setDecisionPrompt(nextPrompt));
    await waitFor(() =>
      expect(result.current.activeDecisionsByKey).toEqual({
        [secondKey]: second,
      }),
    );
    expect(oldSignal?.aborted).toBe(true);
    await act(async () => {
      stale.resolve(Response.json({ cached: { [firstKey]: first } }));
      await stale.promise;
    });
    expect(result.current.activeDecisionsByKey).toEqual({
      [secondKey]: second,
    });
    expect(status.mock.calls.map(([init]) => init)).toEqual(
      [
        [DEFAULT_DECISION_MODEL_ID, DEFAULT_DECISION_PROMPT],
        [nextModelId, DEFAULT_DECISION_PROMPT],
        [nextModelId, nextPrompt],
      ].map(([modelId, decisionPrompt]) => ({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerKeys, modelId, decisionPrompt }),
        signal: expect.any(AbortSignal),
      })),
    );
    act(() => store.setMode("demo"));
    expect(result.current.activeDecisionsByKey).toEqual({});
  });

  it("merges 200-offer decision cache chunks and keeps screening results produced during the lookup", async () => {
    const keys: OfferKey[] = [
      firstKey,
      ...Array.from(
        { length: 199 },
        (_, index): OfferKey => `justjoin:offer-${index}`,
      ),
      secondKey,
    ];
    const first = liveDecision(firstKey, true);
    const second = liveDecision(secondKey, true);
    const fresh = liveDecision(secondKey);
    const pending = Promise.withResolvers<Response>();
    const status = vi
      .fn<(init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }))
      .mockReturnValueOnce(pending.promise);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (input === liveOffersUrl) return offersResponse(keys);
      if (input === "/api/analyze/status") return Response.json({ cached: {} });
      if (input === "/api/decide/status") return status(init);
      if (input === "/api/decide") return Response.json(fresh);
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    useAnalysisStore.getState().setMode("live");
    const { result } = renderHook(useRunnerAndApiKey, createHarness());
    await waitFor(() => expect(status).toHaveBeenCalledTimes(2));
    expect(
      status.mock.calls.map(
        ([init]) => JSON.parse(String(init?.body)).offerKeys,
      ),
    ).toEqual([keys.slice(0, 200), [secondKey]]);

    act(() => result.current.key.setApiKey("test-api-key"));
    await act(() => result.current.runner.runDecisionScreening([secondKey]));
    await act(async () => {
      pending.resolve(Response.json({ cached: { [secondKey]: second } }));
      await pending.promise;
    });
    expect(result.current.runner.activeDecisionsByKey).toEqual({
      [firstKey]: first,
      [secondKey]: fresh,
    });
  });

  it("skips Live screening without a key and clears stale errors when one is saved", async () => {
    const decide = vi.fn((key: OfferKey) => Response.json(liveDecision(key)));
    mockLiveRequests((key) => successfulAnalysis(key), decide);
    const store = useAnalysisStore.getState();
    store.setMode("live");
    const { result } = renderHook(useRunnerAndApiKey, createHarness());
    await waitFor(() =>
      expect(result.current.runner.isLoadingOffers).toBe(false),
    );

    await act(() => result.current.runner.runDecisionScreening([firstKey]));
    expect(decide).not.toHaveBeenCalled();
    expect(result.current.runner).toMatchObject({
      decisionStatus: "idle",
      decisionLastError: null,
    });

    const error = "OpenRouter rejected the API key.";
    act(() => {
      store.addToQueue(offerKeys);
      store.setQueueItemState(firstKey, {
        offerKey: firstKey,
        status: "error",
        error,
      });
      store.setLastError(error, "live", "INVALID_API_KEY");
      store.setDecisionRunnerState({
        decisionLastError: error,
        decisionLastErrorCode: "INVALID_API_KEY",
      });
    });
    act(() => result.current.key.setApiKey("test-api-key"));
    expect(result.current.runner).toMatchObject({
      lastError: null,
      lastErrorCode: null,
      failedCount: 0,
      decisionLastError: null,
      decisionLastErrorCode: null,
    });
    expect(
      useAnalysisStore.getState().queues.live.queueItems[firstKey],
    ).toMatchObject({
      status: "idle",
      error: null,
    });
  });

  it("clears failed decision screening immediately when replacing an invalid API key", async () => {
    const error = "OpenRouter rejected the API key.";
    mockLiveRequests(
      (key) => successfulAnalysis(key),
      (key) =>
        key === firstKey
          ? Response.json(liveDecision(key))
          : Response.json({ error, code: "INVALID_API_KEY" }, { status: 401 }),
    );
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.setConcurrency(1);
    const { result } = renderHook(useRunnerAndApiKey, createHarness());
    await waitFor(() =>
      expect(result.current.runner.isLoadingOffers).toBe(false),
    );

    act(() => result.current.key.setApiKey("sk-bad-key"));
    await act(() =>
      result.current.runner.runDecisionScreening([firstKey, secondKey]),
    );
    expect(result.current.runner).toMatchObject({
      decisionStatus: "completed",
      decisionTotal: 2,
      decisionCompleted: 1,
      decisionPassed: 1,
      decisionFailed: 1,
      decisionLastError: error,
      decisionLastErrorCode: "INVALID_API_KEY",
    });

    act(() => result.current.key.setApiKey("sk-new-key"));

    expect(result.current.runner).toMatchObject({
      decisionStatus: "idle",
      decisionTotal: 0,
      decisionCompleted: 0,
      decisionPassed: 0,
      decisionFailed: 0,
      decisionLastError: null,
      decisionLastErrorCode: null,
      activeDecisionsByKey: { [firstKey]: liveDecision(firstKey) },
    });
  });

  it("clears decision errors on resume and retries rate limits without reporting a failure", async () => {
    const decide = vi
      .fn()
      .mockReturnValueOnce(
        new Response(null, { status: 429, headers: { "Retry-After": "1" } }),
      )
      .mockReturnValueOnce(new Response(null, { status: 429 }))
      .mockReturnValueOnce(new Response(null, { status: 429 }))
      .mockImplementation((key: OfferKey) => Response.json(liveDecision(key)));
    const cached = liveDecision(firstKey, true);
    const fetch = mockLiveRequests((key) => successfulAnalysis(key), decide, {
      [firstKey]: cached,
    });
    const info = vi.spyOn(toast, "info");
    const store = useAnalysisStore.getState();
    store.setMode("live");
    const { result } = renderHook(useRunnerAndApiKey, createHarness());
    await waitFor(() =>
      expect(result.current.runner.activeDecisionsByKey).toEqual({
        [firstKey]: cached,
      }),
    );
    act(() => result.current.key.setApiKey("test-api-key"));
    act(() =>
      store.setDecisionRunnerState({
        decisionStatus: "cancelled",
        decisionFailed: 1,
        decisionLastError: "Previous rate limit",
        decisionLastErrorCode: "RATE_LIMITED",
      }),
    );

    vi.useFakeTimers();
    let run: Promise<void> | undefined;
    await act(async () => {
      run = result.current.runner.runDecisionScreening([
        firstKey,
        secondKey,
        secondKey,
      ]);
      await vi.advanceTimersByTimeAsync(0);
    });
    const noError = {
      decisionFailed: 0,
      decisionLastError: null,
      decisionLastErrorCode: null,
    };
    for (const [attempt, delay] of [
      [1, 1_000],
      [2, 4_000],
      [3, 8_000],
    ] as const) {
      expect(result.current.runner).toMatchObject({
        decisionStatus: "running",
        ...noError,
      });
      await act(() => vi.advanceTimersByTimeAsync(delay - 1));
      expect(decide).toHaveBeenCalledTimes(attempt);
      await act(() => vi.advanceTimersByTimeAsync(1));
    }
    await act(async () => {
      await run;
    });

    const requests = fetch.mock.calls.filter(([url]) => url === "/api/decide");
    expect(requests).toEqual(
      Array.from({ length: 4 }, () => [
        "/api/decide",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-openrouter-api-key": "test-api-key",
          },
          body: JSON.stringify({
            offerKey: secondKey,
            modelId: DEFAULT_DECISION_MODEL_ID,
            decisionPrompt: DEFAULT_DECISION_PROMPT,
          }),
          signal: expect.any(AbortSignal),
        },
      ]),
    );
    expect(result.current.runner).toMatchObject({
      decisionStatus: "completed",
      decisionTotal: 1,
      decisionCompleted: 1,
      decisionPassed: 1,
      ...noError,
      activeDecisionsByKey: {
        [firstKey]: cached,
        [secondKey]: liveDecision(secondKey),
      },
    });
    await act(() =>
      result.current.runner.runDecisionScreening([firstKey, secondKey]),
    );
    expect(decide).toHaveBeenCalledTimes(4);
    expect(info).toHaveBeenCalledWith(
      "These offers have already been screened.",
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
    "stops the screening batch on %i and leaves background analysis running",
    async (status, code, error) => {
      const analysisStarted = Promise.withResolvers<AbortSignal>();
      const pendingAnalysis = Promise.withResolvers<Response>();
      const analyze = (_key: OfferKey, signal: AbortSignal) => {
        analysisStarted.resolve(signal);
        return pendingAnalysis.promise;
      };
      const decide = vi.fn((key: OfferKey, signal: AbortSignal) =>
        key === firstKey
          ? Response.json({ error, code }, { status })
          : waitForAbort(signal),
      );
      const fetch = mockLiveRequests(analyze, decide);
      const errorToast = vi.spyOn(toast, "error");
      const store = useAnalysisStore.getState();
      store.setMode("live");
      store.setConcurrency(2);
      store.addToQueue(offerKeys);
      const { result } = renderHook(useRunnerAndApiKey, createHarness());
      await waitFor(() => {
        expect(result.current.runner.isLoadingOffers).toBe(false);
        expect(result.current.runner.isCheckingCache).toBe(false);
      });
      act(() => result.current.key.setApiKey("test-api-key"));

      await act(async () => {
        const analysis = result.current.runner.analyzeSingle(firstKey);
        const analysisSignal = await analysisStarted.promise;
        await result.current.runner.runDecisionScreening(offerKeys);
        expect(analysisSignal.aborted).toBe(false);
        pendingAnalysis.resolve(successfulAnalysis(firstKey));
        await analysis;
      });

      expect(result.current.runner).toMatchObject({
        decisionStatus: "completed",
        decisionTotal: 3,
        decisionCompleted: 0,
        decisionFailed: 1,
        decisionLastError: error,
        decisionLastErrorCode: code,
        activeDecisionsByKey: {},
        completedCount: 1,
        lastError: null,
      });
      expect(errorToast).toHaveBeenCalledExactlyOnceWith(error);
      expect(decide.mock.calls.map(([key]) => key)).toEqual([
        firstKey,
        secondKey,
      ]);
      expect(decide.mock.calls[1]?.[1].aborted).toBe(true);
      expect(fetch).toHaveBeenCalledWith(
        "/api/decide",
        expect.objectContaining({
          headers: {
            "Content-Type": "application/json",
            "x-openrouter-api-key": "test-api-key",
          },
        }),
      );
      act(() => result.current.key.setApiKey("replacement-api-key"));
      expect(result.current.runner).toMatchObject({
        decisionLastError: null,
        decisionLastErrorCode: null,
      });
      act(() => store.setMode("demo"));
      expect(result.current.runner).toMatchObject({
        decisionStatus: "idle",
        decisionLastError: null,
      });
    },
  );

  it("cancels Demo screening and resumes against fixtures without calling the Live APIs", async () => {
    const [key] = MOCK_OFFERS.map(getOfferKey);
    if (!key) throw new Error("Expected an offer fixture.");
    const fixture = DEMO_DECISIONS[key];
    if (!fixture) throw new Error("Expected a Demo decision fixture.");
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ items: MOCK_OFFERS }));
    const { result } = renderHook(useAnalysisRunner, createHarness());
    await waitFor(() => expect(result.current.isLoadingOffers).toBe(false));
    await act(async () => {
      const run = result.current.runDecisionScreening([key]);
      result.current.cancelDecisionScreening();
      await run;
    });
    expect(result.current).toMatchObject({
      decisionStatus: "cancelled",
      decisionCompleted: 0,
      decisionFailed: 0,
      activeDecisionsByKey: {},
    });

    await act(() => result.current.runDecisionScreening([key]));
    const decision = result.current.activeDecisionsByKey[key];
    expect(decision).toMatchObject({
      ...fixture,
      decidedAt: expect.any(String),
    });
    expect(decision).not.toBe(fixture);
    expect(decision?.decidedAt).not.toBe(fixture.decidedAt);
    expect(
      JSON.parse(window.localStorage.getItem("ai-job-matcher-queue") ?? "{}")
        .state,
    ).toEqual({ demoQueuedKeys: [], liveQueuedKeys: [] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("loads Live cache hits without a key or queue and replaces them for each configuration", async () => {
    const first = liveAnalysis(firstKey, true);
    const nextModelId = "openai/gpt-4.1-mini";
    const second = { ...liveAnalysis(secondKey, true), modelId: nextModelId };
    const { fetch, analysisStatus } = mockAnalysisCacheRequests();
    analysisStatus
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
      expect(Object.keys(result.current.offersByKey)).toEqual(
        MOCK_OFFERS.map(getOfferKey),
      ),
    );
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      demoOffersUrl,
      expect.anything(),
    );

    act(() => store.setMode("live"));
    await waitFor(() =>
      expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
        [firstKey]: first,
      }),
    );
    expect(fetch).toHaveBeenCalledWith(liveOffersUrl, expect.anything());
    expect(Object.keys(result.current.offersByKey)).toEqual(offerKeys);
    expect(analysisStatus).toHaveBeenNthCalledWith(1, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        offerKeys,
        modelId: DEFAULT_OPENROUTER_MODEL_ID,
        userPrompt: DEFAULT_USER_PROMPT,
      }),
      signal: expect.any(AbortSignal),
    });
    expect(useAnalysisStore.getState().queues.live.queuedKeys).toEqual([]);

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
      analysisStatus.mock.calls.map(([init]) => JSON.parse(String(init?.body))),
    ).toEqual([
      {
        offerKeys,
        modelId: DEFAULT_OPENROUTER_MODEL_ID,
        userPrompt: DEFAULT_USER_PROMPT,
      },
      { offerKeys, modelId: nextModelId, userPrompt: DEFAULT_USER_PROMPT },
      { offerKeys, modelId: nextModelId, userPrompt: nextPrompt },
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
    const { offers, analysisStatus } = mockAnalysisCacheRequests();
    offers.mockResolvedValueOnce(offersResponse([thirdKey]));
    analysisStatus.mockReturnValueOnce(pending.promise);
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.setLiveAnalysis(thirdKey, previous);
    const harness = createHarness();
    renderHook(useAnalysisRunner, harness);
    await waitFor(() => expect(analysisStatus).toHaveBeenCalledTimes(1));
    const oldSignal = analysisStatus.mock.calls[0]?.[0]?.signal;

    const keys: OfferKey[] = [
      firstKey,
      ...Array.from(
        { length: 199 },
        (_, index): OfferKey => `justjoin:offer-${index}`,
      ),
      secondKey,
    ];
    offers.mockResolvedValueOnce(offersResponse(keys));
    analysisStatus
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }))
      .mockResolvedValueOnce(
        Response.json({ cached: { [secondKey]: second } }),
      );
    await act(() =>
      harness.client.invalidateQueries({
        queryKey: ["offers", "lookup", "live"],
      }),
    );
    await waitFor(() => expect(oldSignal?.aborted).toBe(true));
    await waitFor(() =>
      expect(useAnalysisStore.getState().liveAnalysesByKey).toEqual({
        [firstKey]: first,
        [secondKey]: second,
      }),
    );
    expect(
      analysisStatus.mock.calls
        .slice(1)
        .map(([init]) => JSON.parse(String(init?.body)).offerKeys),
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
    const { fetch, offers, analysisStatus } = mockAnalysisCacheRequests();
    offers.mockResolvedValueOnce(offersResponse([firstKey]));
    analysisStatus
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(Response.json({ cached: { [firstKey]: first } }));
    useAnalysisStore.getState().setMode("live");
    useAnalysisStore.getState().addToQueue([firstKey]);
    const { result } = renderHook(useAnalysisRunner, createHarness());
    await waitFor(() => expect(analysisStatus).toHaveBeenCalledTimes(1));

    await act(() => result.current.analyzeSingle(firstKey));
    expect(
      useAnalysisStore.getState().queues.live.queueItems[firstKey]?.status,
    ).toBe("success");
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
    expect(
      fetch.mock.calls
        .map(([url]) => url)
        .filter((url) => url !== "/api/decide/status"),
    ).toEqual([
      liveOffersUrl,
      "/api/analyze/status",
      "/api/analyze",
      "/api/analyze/status",
    ]);
  });

  it.each(["success", "failure"] as const)(
    "tracks an unqueued single analysis until %s and ignores duplicate calls",
    async (outcome) => {
      const response = Promise.withResolvers<Response>();
      const analyze = vi.fn(() => response.promise);
      mockLiveRequests(analyze);
      const errorToast = vi.spyOn(toast, "error");
      useAnalysisStore.getState().setMode("live");
      const { result } = renderHook(useAnalysisRunner, createHarness());
      await waitFor(() => {
        expect(result.current.isLoadingOffers).toBe(false);
        expect(result.current.isCheckingCache).toBe(false);
      });

      expect(result.current.isAnalyzingOffer(firstKey)).toBe(false);
      const { analyzeSingle } = result.current;
      let run: Promise<void> | undefined;
      await act(async () => {
        run = analyzeSingle(firstKey);
        await analyzeSingle(firstKey);
      });
      expect(
        useAnalysisStore.getState().queues.live.queueItems[firstKey],
      ).toBeUndefined();
      expect(result.current.isAnalyzingOffer(firstKey)).toBe(true);
      expect(result.current.isAnalyzingOffer(secondKey)).toBe(false);
      expect(analyze).toHaveBeenCalledTimes(1);
      expect(errorToast).not.toHaveBeenCalled();

      await act(async () => {
        response.resolve(
          outcome === "success"
            ? successfulAnalysis(firstKey)
            : new Response(null, { status: 500 }),
        );
        await run;
      });

      expect(result.current.isAnalyzingOffer(firstKey)).toBe(false);
    },
  );

  it("skips existing Demo results and retains simulated successes until cleared", async () => {
    const fetch = mockLiveRequests((key) => successfulAnalysis(key));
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

    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
      queuedKeys: [cachedKey, newKey],
      queueItems: {
        [newKey]: { offerKey: newKey, status: "success", error: null },
      },
      runnerStatus: "completed",
      batchSucceeded: 1,
      batchTotal: 1,
    });
    expect(useAnalysisStore.getState()).toMatchObject({
      demoAnalysesByKey: {
        [cachedKey]: { mode: "demo" },
        [newKey]: { mode: "demo", userPrompt: DEFAULT_USER_PROMPT },
      },
      liveAnalysesByKey: {},
    });
    expect(result.current.completedCount).toBe(2);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      demoOffersUrl,
      expect.anything(),
    );
    act(() => useAnalysisStore.getState().setMode("live"));
    expect(result.current).toMatchObject({
      status: "idle",
      toAnalyzeCount: 0,
      completedCount: 0,
      batchTotal: 0,
    });
    act(() => useAnalysisStore.getState().setMode("demo"));
    expect(result.current.completedCount).toBe(2);
    act(() => useAnalysisStore.getState().clearCompleted());
    expect(result.current.completedCount).toBe(0);
    expect(useAnalysisStore.getState().queues.demo).toMatchObject({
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
    expect(useAnalysisStore.getState().queues.live.queuedKeys).toEqual(
      offerKeys,
    );
    expect(useAnalysisStore.getState().liveAnalysesByKey).toMatchObject({
      [firstKey]: { cached: true },
      [thirdKey]: { cached: false },
    });
    expect(useAnalysisStore.getState().queues.live.queueItems).toEqual({
      [firstKey]: { offerKey: firstKey, status: "success", error: null },
      [thirdKey]: { offerKey: thirdKey, status: "success", error: null },
      [secondKey]: {
        offerKey: secondKey,
        status: "error",
        error: "The requested offer was not found.",
      },
    });
    expect(window.localStorage.getItem("ai-job-matcher-queue")).toBe(
      JSON.stringify({
        state: { demoQueuedKeys: [], liveQueuedKeys: offerKeys },
        version: 1,
      }),
    );
    expect(successToast).not.toHaveBeenCalled();

    analyze.mockImplementation((key) => successfulAnalysis(key));
    await act(() => result.current.retryFailed());

    expect(useAnalysisStore.getState().queues.live).toMatchObject({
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
    expect(useAnalysisStore.getState().queues.live.queuedKeys).toEqual([]);
    expect(useAnalysisStore.getState().queues.live.queueItems).toEqual({});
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
      expect(useAnalysisStore.getState().queues.live.queuedKeys).toEqual(
        offerKeys,
      );
      await act(() => result.current.run());
      expect(result.current.completedCount).toBe(3);
    }
    expect(analyze.mock.calls.map(([key]) => key)).toEqual([
      ...offerKeys,
      ...offerKeys,
      ...offerKeys,
    ]);
  });

  it.each(["run", "retryFailed", "analyzeSingle"] as const)(
    "cleans up Live %s in its original queue after switching modes",
    async (action) => {
      const requestStarted = Promise.withResolvers<AbortSignal>();
      const response = Promise.withResolvers<Response>();
      mockLiveRequests((_key, signal) => {
        requestStarted.resolve(signal);
        return response.promise;
      });
      const store = useAnalysisStore.getState();
      store.addToQueue([firstKey], "demo");
      store.setLastError("Demo error", "demo");
      store.setMode("live");
      store.addToQueue([firstKey]);
      if (action === "retryFailed") {
        store.setQueueItemState(firstKey, {
          offerKey: firstKey,
          status: "error",
          error: "Previous attempt failed",
        });
      }
      const demoQueue = useAnalysisStore.getState().queues.demo;
      const { result } = renderHook(useAnalysisRunner, createHarness());
      await waitFor(() => expect(result.current.isCheckingCache).toBe(false));

      await act(async () => {
        const run =
          action === "analyzeSingle"
            ? result.current.analyzeSingle(firstKey)
            : result.current[action]();
        const signal = await requestStarted.promise;
        store.setMode("demo");
        expect(signal.aborted).toBe(true);
        response.resolve(successfulAnalysis(firstKey));
        await run;
      });

      const state = useAnalysisStore.getState();
      expect(state.queues.demo).toBe(demoQueue);
      expect(state.queues.live.runnerStatus).toBe("idle");
      expect(state.queues.live.queueItems[firstKey]?.status).toBe(
        action === "analyzeSingle" ? "queued" : "idle",
      );
      expect(state.liveAnalysesByKey).toEqual({});
    },
  );

  it("cleans up screening progress in the mode where screening started", async () => {
    const requestStarted = Promise.withResolvers<AbortSignal>();
    const response = Promise.withResolvers<Response>();
    mockLiveRequests(
      (key) => successfulAnalysis(key),
      (_key, signal) => {
        requestStarted.resolve(signal);
        return response.promise;
      },
    );
    const store = useAnalysisStore.getState();
    store.setMode("live");
    const { result } = renderHook(useRunnerAndApiKey, createHarness());
    act(() => result.current.key.setApiKey("test-api-key"));
    const demoProgress = useAnalysisStore.getState().decisionRunners.demo;

    await act(async () => {
      const run = result.current.runner.runDecisionScreening([firstKey]);
      const signal = await requestStarted.promise;
      store.setMode("demo");
      expect(signal.aborted).toBe(true);
      response.resolve(Response.json(liveDecision(firstKey)));
      await run;
    });

    const state = useAnalysisStore.getState();
    expect(state.decisionRunners.demo).toBe(demoProgress);
    expect(state.decisionRunners.live).toMatchObject({
      decisionStatus: "idle",
      decisionCompleted: 0,
    });
    expect(state.liveDecisionsByKey).toEqual({});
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
    expect(
      useAnalysisStore.getState().queues.live.queueItems[firstKey]?.status,
    ).toBe("success");
    expect(
      fetch.mock.calls
        .map(([url]) => url)
        .filter((url) => url !== "/api/decide/status"),
    ).toEqual([liveOffersUrl, "/api/analyze/status", "/api/analyze"]);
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
        lastErrorCode: code,
      });
      expect(analyze.mock.calls.map(([key]) => key)).toEqual([
        firstKey,
        secondKey,
      ]);
      expect(useAnalysisStore.getState().queues.live.queueItems).toMatchObject({
        [firstKey]: { status: "error", error },
        [secondKey]: { status: "idle", error: null },
        [thirdKey]: { status: "idle", error: null },
      });

      expect(useAnalysisStore.getState().queues.live.queuedKeys).toEqual(
        offerKeys,
      );

      analyze.mockImplementation((key) => successfulAnalysis(key));
      await act(() => result.current.retryFailed());

      expect(result.current).toMatchObject({
        failedCount: 0,
        batchSucceeded: 1,
        lastError: null,
        lastErrorCode: null,
      });
      expect(analyze.mock.calls.map(([key]) => key)).toEqual([
        firstKey,
        secondKey,
        firstKey,
      ]);
      expect(useAnalysisStore.getState().queues.live.queuedKeys).toEqual(
        offerKeys,
      );
      expect(
        useAnalysisStore.getState().queues.live.queueItems[firstKey]?.status,
      ).toBe("success");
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

    let batch: Promise<void> | undefined;
    await act(async () => {
      batch = result.current.run();
      await secondRequestStarted.promise;
    });
    expect(useAnalysisStore.getState().queues.live).toMatchObject({
      queuedKeys: offerKeys,
      batchSucceeded: 1,
      batchTotal: 3,
    });
    expect(result.current.isAnalyzingOffer(firstKey)).toBe(false);
    expect(result.current.isAnalyzingOffer(secondKey)).toBe(true);
    expect(result.current.isAnalyzingOffer(thirdKey)).toBe(false);
    await act(async () => {
      result.current.cancel();
      await batch;
    });

    expect(result.current.isAnalyzingOffer(secondKey)).toBe(false);
    expect(result.current).toMatchObject({
      status: "cancelled",
      batchSucceeded: 1,
      batchTotal: 3,
      failedCount: 0,
      lastError: null,
    });
    expect(useAnalysisStore.getState().queues.live.queueItems).toEqual({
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

  it("reports an analysis rate limit only after all three retries and caps Retry-After at one minute", async () => {
    const message = "Too many requests. Please wait and try again.";
    const limit = () =>
      Response.json({ code: "RATE_LIMITED", error: message }, { status: 429 });
    const analyze = vi
      .fn((key: OfferKey) => successfulAnalysis(key))
      .mockImplementationOnce(limit)
      .mockReturnValueOnce(
        new Response(null, { status: 429, headers: { "Retry-After": "600" } }),
      )
      .mockImplementationOnce(limit)
      .mockImplementationOnce(limit);
    mockLiveRequests(analyze);
    const { result } = await renderLiveRunner(1);

    vi.useFakeTimers();
    let run: Promise<void> | undefined;
    await act(async () => {
      run = result.current.run();
      await vi.advanceTimersByTimeAsync(0);
    });
    for (const [attempt, delay] of [
      [1, 2_000],
      [2, 60_000],
      [3, 8_000],
    ] as const) {
      await act(() => vi.advanceTimersByTimeAsync(delay - 1));
      expect(analyze).toHaveBeenCalledTimes(attempt);
      expect(result.current).toMatchObject({
        failedCount: 0,
        lastErrorCode: null,
      });
      await act(() => vi.advanceTimersByTimeAsync(1));
    }
    await act(async () => {
      await run;
    });

    expect(analyze.mock.calls.map(([key]) => key)).toEqual([
      firstKey,
      firstKey,
      firstKey,
      firstKey,
      secondKey,
      thirdKey,
    ]);
    expect(result.current).toMatchObject({
      failedCount: 1,
      batchSucceeded: 2,
      lastError: message,
      lastErrorCode: "RATE_LIMITED",
    });
    act(() => useAnalysisStore.getState().removeFromQueue(firstKey));
    expect(result.current).toMatchObject({
      failedCount: 0,
      lastError: null,
      lastErrorCode: null,
    });
  });

  it.each(["Clear pending", "Remove"])(
    "skips unstarted Live requests after %s during a batch",
    async (action) => {
      const requestStarted = Promise.withResolvers<void>();
      const firstResponse = Promise.withResolvers<Response>();
      const analyze = vi.fn((key: OfferKey) => {
        if (key !== firstKey) return successfulAnalysis(key);
        requestStarted.resolve();
        return firstResponse.promise;
      });
      mockLiveRequests(analyze);
      const { result } = await renderLiveRunner(1);

      await act(async () => {
        const batch = result.current.run();
        await requestStarted.promise;
        const store = useAnalysisStore.getState();
        if (action === "Clear pending") store.clearPending();
        else store.removeFromQueue(secondKey);
        firstResponse.resolve(successfulAnalysis(firstKey));
        await batch;
      });

      const remainingKeys =
        action === "Clear pending" ? [firstKey] : [firstKey, thirdKey];
      expect(analyze.mock.calls.map(([key]) => key)).toEqual(remainingKeys);
      expect(useAnalysisStore.getState().queues.live).toMatchObject({
        queuedKeys: remainingKeys,
        runnerStatus: "completed",
        batchTotal: remainingKeys.length,
        batchSucceeded: remainingKeys.length,
      });
    },
  );
});
