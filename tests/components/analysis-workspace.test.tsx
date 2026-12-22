import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalysisWorkspace } from "@/features/analysis/components/analysis-workspace";
import { GlobalByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import { DEFAULT_USER_PROMPT } from "@/features/analysis/constants";
import { AnalysisRunnerProvider } from "@/features/analysis/context/analysis-runner-context";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import * as demo from "@/features/analysis/demo-runner";
import {
  selectActiveQueue,
  useAnalysisStore,
} from "@/features/analysis/store/analysis-store";
import { getOfferKey } from "@/features/offers/filtering";
import { formatOfferSalary } from "@/features/offers/salary";
import {
  DEMO_ANALYSES,
  INITIAL_DEMO_ANALYZED_KEYS,
} from "@/mocks/demo-analyses";
import { MOCK_OFFERS } from "@/mocks/offers";

const [first, second] = MOCK_OFFERS;
if (!first || !second) throw new Error("Expected two offer fixtures.");
const firstKey = getOfferKey(first);
const secondKey = getOfferKey(second);
const result = DEMO_ANALYSES[firstKey];
const secondResult = DEMO_ANALYSES[secondKey];
if (!result || !secondResult) throw new Error("Expected demo results.");

function renderWorkspace() {
  history.replaceState(null, "", "/analysis");
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    if (
      input === "/api/offers?all=true&mode=demo" ||
      input === "/api/offers?all=true&mode=live"
    )
      return Response.json({ items: MOCK_OFFERS });
    if (input === "/api/analyze/status" || input === "/api/decide/status")
      return Response.json({ cached: {}, uncachedKeys: [] });
    throw new Error(`Unexpected request to ${input}`);
  });
  render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <ApiKeyProvider>
          <AnalysisRunnerProvider>
            <GlobalByokKeyDialog />
            <AnalysisWorkspace />
          </AnalysisRunnerProvider>
        </ApiKeyProvider>
      </NuqsAdapter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
  history.replaceState(null, "", "/");
});

describe("Analysis workspace", () => {
  it("shows loading, then returns to the filtered offers from either empty-state link", async () => {
    const query = "?search=engineer&workModes=remote&page=2";
    useAnalysisStore.getState().setLastOffersQuery(query);
    renderWorkspace();
    expect(screen.getByText("Loading job offers")).toBeInTheDocument();
    expect(
      await screen.findByText("No offers added for analysis"),
    ).toBeVisible();
    for (const name of ["Back to offers", "Browse offers"]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        `/${query}`,
      );
    }
  });

  it("shows only the active mode's shortlist", async () => {
    const store = useAnalysisStore.getState();
    store.addToQueue([firstKey]);
    renderWorkspace();
    const table = () => screen.findByRole("table", { name: "Queued offers" });
    expect(within(await table()).getByText(first.title)).toBeVisible();

    act(() => store.setMode("live"));
    expect(
      await screen.findByText("No offers added for analysis"),
    ).toBeVisible();
    expect(screen.queryByText(first.title)).not.toBeInTheDocument();

    act(() => store.addToQueue([secondKey]));
    const liveTable = within(await table());
    expect(liveTable.getByText(second.title)).toBeVisible();
    expect(liveTable.queryByText(first.title)).not.toBeInTheDocument();

    act(() => store.setMode("demo"));
    const demoTable = within(await table());
    expect(demoTable.getByText(first.title)).toBeVisible();
    expect(demoTable.queryByText(second.title)).not.toBeInTheDocument();
  });

  it.each(["Remove", "Clear completed", "Clear all"])(
    "paginates seven queued offers and clamps the second page after %s",
    async (action) => {
      const offers = MOCK_OFFERS.filter(
        (offer) => !INITIAL_DEMO_ANALYZED_KEYS.includes(getOfferKey(offer)),
      ).slice(0, 7);
      const lastOffer = offers[6];
      if (!lastOffer) throw new Error("Expected seven unanalyzed offers.");

      const store = useAnalysisStore.getState();
      store.addToQueue(offers.map(getOfferKey));
      if (action === "Clear completed") {
        const key = getOfferKey(lastOffer);
        store.setQueueItemState(key, {
          offerKey: key,
          status: "success",
          error: null,
        });
      }

      const user = renderWorkspace();
      const table = within(
        await screen.findByRole("table", { name: "Queued offers" }),
      );
      const pagination = within(
        screen.getByRole("navigation", { name: "Queued offers pagination" }),
      );
      const previous = pagination.getByRole("button", {
        name: "Previous page",
      });
      const next = pagination.getByRole("button", { name: "Next page" });
      expect(previous).toBeDisabled();
      expect(table.getAllByRole("button", { name: "Details" })).toHaveLength(6);
      expect(table.queryByText(lastOffer.title)).not.toBeInTheDocument();
      expect(screen.getByText(/^Showing/)).toHaveTextContent(
        "Showing 1–6 of 7 queued offers",
      );

      await user.click(next);
      expect(table.getAllByRole("button", { name: "Details" })).toHaveLength(1);
      expect(table.getByText(lastOffer.title)).toBeVisible();
      expect(screen.getByText(/^Showing/)).toHaveTextContent(
        "Showing 7–7 of 7 queued offers",
      );
      expect(
        pagination.getByRole("button", { name: "Page 2", current: "page" }),
      ).toBeVisible();
      expect(previous).toBeEnabled();
      expect(next).toBeDisabled();
      await waitFor(() => expect(location.search).toBe("?page=2"));

      await user.click(
        (action === "Remove" ? table : screen).getByRole("button", {
          name: action === "Remove" ? `Remove ${lastOffer.title}` : action,
        }),
      );

      if (action !== "Remove") {
        const dialog = within(await screen.findByRole("alertdialog"));
        await user.click(dialog.getByRole("button", { name: action }));
      }
      if (action === "Clear all") {
        expect(screen.getByText("No offers added for analysis")).toBeVisible();
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
      } else {
        expect(table.getAllByRole("button", { name: "Details" })).toHaveLength(
          6,
        );
        expect(
          pagination.getByRole("button", { name: "Page 1", current: "page" }),
        ).toBeVisible();
        expect(
          pagination.queryByRole("button", { name: "Page 2" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText(/^Showing/)).toHaveTextContent(
          "Showing 1–6 of 6 queued offers",
        );
      }
      await waitFor(() => expect(location.search).toBe(""));
    },
  );

  it("runs at the chosen concurrency, cancels and resumes with completed scores still in the queue", async () => {
    const simulate = vi
      .spyOn(demo, "runDemoOfferSimulation")
      .mockImplementationOnce(
        (_key, options) =>
          new Promise((_resolve, reject) => {
            options?.signal?.addEventListener("abort", () =>
              reject(options.signal?.reason),
            );
          }),
      )
      .mockResolvedValueOnce(result)
      .mockResolvedValueOnce(secondResult);
    useAnalysisStore.getState().addToQueue([firstKey, secondKey]);
    const user = renderWorkspace();
    const table = within(
      await screen.findByRole("table", { name: "Queued offers" }),
    );
    expect(table.getAllByText("Pending")).toHaveLength(2);
    expect(table.getByText(first.company)).toBeVisible();
    const row = table.getByRole("row", { name: new RegExp(first.company) });
    expect(within(row).getByText(formatOfferSalary(first))).toBeVisible();
    const concurrency = screen.getByRole("combobox", { name: "Concurrency" });
    expect(within(concurrency).getAllByRole("option")).toHaveLength(5);
    await user.selectOptions(concurrency, "1");
    expect(useAnalysisStore.getState().concurrency).toBe(1);
    await user.click(screen.getByRole("button", { name: "Run analysis" }));
    expect(concurrency).toBeDisabled();
    expect(table.getByText("Analyzing...")).toBeVisible();
    expect(table.getByText("Queued")).toBeVisible();
    expect(simulate).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await table.findAllByText("Cancelled")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Run remaining" }));
    expect(simulate).toHaveBeenCalledTimes(3);
    expect(
      within(row).getByRole("cell", {
        name: new RegExp(`${result.result.matchScore} / 100`),
      }),
    ).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      firstKey,
      secondKey,
    ]);
  });

  it("shows the error on its row, retries only failures, and clears completed offers separately", async () => {
    const store = useAnalysisStore.getState();
    store.addToQueue([firstKey, secondKey]);
    store.setQueueItemState(firstKey, {
      offerKey: firstKey,
      status: "error",
      error: "Request timed out.",
    });
    const simulate = vi
      .spyOn(demo, "runDemoOfferSimulation")
      .mockResolvedValue(result);
    const user = renderWorkspace();
    const row = within(
      await screen.findByRole("row", { name: new RegExp(first.company) }),
    );
    expect(row.getByText("Failed")).toBeVisible();
    expect(row.getByText("Request timed out.")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("1 analysis failed");
    await user.click(screen.getByRole("button", { name: "Retry failed" }));
    expect(simulate).toHaveBeenCalledExactlyOnceWith(
      firstKey,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const clearCompleted = screen.getByRole("button", {
      name: "Clear completed",
    });
    await user.click(clearCompleted);
    const completedDialog = await screen.findByRole("alertdialog", {
      name: "Clear completed offers?",
    });
    expect(completedDialog).toHaveAccessibleDescription(
      "Remove 1 completed offer from the analysis workspace list? Cached scores will remain saved.",
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      firstKey,
      secondKey,
    ]);
    const cancel = within(completedDialog).getByRole("button", {
      name: "Cancel",
    });
    await waitFor(() => expect(cancel).toHaveFocus());
    await user.click(cancel);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(clearCompleted).toHaveFocus();
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      firstKey,
      secondKey,
    ]);

    await user.click(clearCompleted);
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Clear completed",
      }),
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      secondKey,
    ]);
    expect(
      useAnalysisStore.getState().demoAnalysesByKey[firstKey],
    ).toBeDefined();
    const table = within(screen.getByRole("table", { name: "Queued offers" }));
    expect(table.queryByText(first.title)).not.toBeInTheDocument();
    expect(table.getByText(second.title)).toBeVisible();
    const clearAll = screen.getByRole("button", { name: "Clear all" });
    await user.click(clearAll);
    const allDialog = await screen.findByRole("alertdialog", {
      name: "Clear all offers?",
    });
    expect(allDialog).toHaveAccessibleDescription(
      "Remove 1 offer from the analysis workspace list?",
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      secondKey,
    ]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(clearAll).toHaveFocus();
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      secondKey,
    ]);

    await user.click(clearAll);
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Clear all",
      }),
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual(
      [],
    );
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse offers" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("displays current queue progress after clearing pending offers and removing a success", async () => {
    const store = useAnalysisStore.getState();
    const offers = MOCK_OFFERS.filter(
      (offer) => !INITIAL_DEMO_ANALYZED_KEYS.includes(getOfferKey(offer)),
    ).slice(0, 12);
    const [firstOffer] = offers;
    if (!firstOffer) throw new Error("Expected offer fixtures.");
    const keys = offers.map(getOfferKey);
    store.addToQueue(keys);
    const items = store.startBatch(keys, []);
    for (const item of items.slice(0, 7)) {
      store.completeAnalysis(
        { ...result, offerKey: item.offerKey },
        item,
        true,
      );
    }
    store.setRunnerStatus("completed");
    const user = renderWorkspace();
    const table = within(
      await screen.findByRole("table", { name: "Queued offers" }),
    );
    expect(screen.getByText("7 / 12 succeeded")).toBeVisible();

    act(() => store.clearPending());
    expect(screen.getByText("7 / 7 succeeded")).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );

    await user.click(
      table.getByRole("button", { name: `Remove ${firstOffer.title}` }),
    );
    expect(screen.getByText("6 / 6 succeeded")).toBeVisible();
  });

  it("opens the shared key dialog from a Live API alert even without individual failures", async () => {
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.setLastError(
      "OpenRouter rejected the API key.",
      "live",
      "INVALID_API_KEY",
    );
    const user = renderWorkspace();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("OpenRouter rejected the API key.");
    expect(alert).toHaveClass("text-destructive");
    await user.click(
      within(alert).getByRole("button", { name: "Configure key" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Configure AI & Key" }),
    ).toBeVisible();
    expect(useAnalysisStore.getState().isConfigOpen).toBe(true);
    await user.keyboard("{Escape}");
    expect(useAnalysisStore.getState().isConfigOpen).toBe(false);
  });

  it("shows a rate-limit alert without a key action", () => {
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.setLastError(
      "OpenRouter rate limit reached.",
      "live",
      "RATE_LIMITED",
    );
    renderWorkspace();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("OpenRouter rate limit reached.");
    expect(
      within(alert).queryByRole("button", { name: "Configure key" }),
    ).not.toBeInTheDocument();
  });

  it("warns before ten uncached Live requests and blocks a run without a key", async () => {
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.addToQueue(MOCK_OFFERS.slice(0, 10).map(getOfferKey));
    renderWorkspace();
    await screen.findByRole("table");
    expect(screen.getByText(/requires an OpenRouter API key/)).toBeVisible();
    expect(screen.getByText(/10 API requests/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Run analysis" })).toBeDisabled();
  });

  it("shows the configured models and full multiline analysis prompt", async () => {
    const store = useAnalysisStore.getState();
    const userPrompt =
      "Focus on frontend product engineering with React and TypeScript.\nPrefer teams that build accessible web applications and test their components.";
    store.setModelId("openai/current-model");
    store.setDecisionModelId("google/current-decision-model");
    store.setUserPrompt(userPrompt);

    const user = renderWorkspace();
    const config = within(
      screen.getByRole("region", { name: "Active AI Configuration" }),
    );
    expect(config.getByText("openai/current-model")).toBeVisible();
    expect(config.getByText("google/current-decision-model")).toBeVisible();
    const prompt = config.getByText(userPrompt, {
      normalizer: (text) => text,
    });
    expect(prompt).toBeVisible();
    expect(prompt).toHaveClass(
      "whitespace-pre-wrap",
      "max-h-24",
      "overflow-y-auto",
    );
    await user.click(config.getByRole("button", { name: "Edit" }));
    expect(
      await screen.findByRole("dialog", { name: "Configure AI & Key" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
  });

  it.each([
    {
      label: "the saved prompt",
      savedPrompt: "Prioritize accessible frontend applications.",
    },
    { label: "the default prompt for an older run", savedPrompt: undefined },
  ])("shows $label only after opening run details", async ({ savedPrompt }) => {
    const store = useAnalysisStore.getState();
    const historical = {
      ...result,
      modelId: "demo/historical-model",
      userPrompt: savedPrompt,
    };
    const expectedPrompt = savedPrompt ?? DEFAULT_USER_PROMPT;
    const otherPrompt = "Prefer data engineering.";
    store.setDemoAnalysis(firstKey, historical);
    store.setDemoAnalysis(secondKey, {
      ...secondResult,
      userPrompt: otherPrompt,
    });
    store.setUserPrompt("Focus on product engineering.");
    store.addToQueue([firstKey, secondKey]);

    const user = renderWorkspace();
    const table = within(
      await screen.findByRole("table", { name: "Queued offers" }),
    );
    const row = within(
      table.getByRole("row", { name: new RegExp(first.company) }),
    );
    expect(screen.queryByText(historical.modelId)).not.toBeInTheDocument();
    expect(screen.queryByText(expectedPrompt)).not.toBeInTheDocument();
    await user.click(row.getByRole("button", { name: "Show run details" }));
    const popover = within(
      await screen.findByRole("dialog", { name: "Run details" }),
    );
    expect(popover.getByText(historical.modelId)).toBeVisible();
    expect(popover.getByText(expectedPrompt)).toBeVisible();
    expect(popover.queryByText("Default prompt")).not.toBeInTheDocument();
    expect(popover.getByText(historical.analyzedAt)).toHaveAttribute(
      "datetime",
      historical.analyzedAt,
    );
    expect(popover.queryByText(otherPrompt)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: first.title }),
    ).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(row.getByRole("button", { name: "Details" }));
    const drawer = within(
      await screen.findByRole("dialog", { name: first.title }),
    );
    expect(drawer.getByText(expectedPrompt)).not.toBeVisible();
    await user.click(drawer.getByText("Run details"));
    expect(drawer.getByText(historical.modelId)).toBeVisible();
    expect(drawer.getByText(expectedPrompt)).toBeVisible();
    expect(drawer.queryByText("Default prompt")).not.toBeInTheDocument();
  });

  it("opens details locally, analyzes and toggles the offer, then removes it from the table", async () => {
    const store = useAnalysisStore.getState();
    const userPrompt = "Prefer remote TypeScript roles.";
    store.addToQueue([firstKey]);
    store.setUserPrompt(userPrompt);
    const simulate = vi
      .spyOn(demo, "runDemoOfferSimulation")
      .mockResolvedValue(result);
    const user = renderWorkspace();
    const url = location.href;
    const table = within(
      await screen.findByRole("table", { name: "Queued offers" }),
    );
    await user.click(table.getByRole("button", { name: "Details" }));
    const drawer = within(
      await screen.findByRole("dialog", { name: first.title }),
    );
    expect(location.href).toBe(url);
    await user.click(drawer.getByRole("button", { name: "In analysis" }));
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual(
      [],
    );
    await user.click(drawer.getByRole("button", { name: "Add to analysis" }));
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual([
      firstKey,
    ]);
    const [analyze] = drawer.getAllByRole("button", { name: "Analyze offer" });
    if (!analyze) throw new Error("Expected an Analyze offer button.");
    await user.click(analyze);
    expect(simulate).toHaveBeenCalledExactlyOnceWith(
      firstKey,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(drawer.getByText(result.result.reasoning)).toBeVisible();
    expect(
      useAnalysisStore.getState().demoAnalysesByKey[firstKey]?.userPrompt,
    ).toBe(DEFAULT_USER_PROMPT);
    await user.click(drawer.getByRole("button", { name: "Close" }));
    await user.click(
      within(screen.getByRole("table", { name: "Queued offers" })).getByRole(
        "button",
        { name: `Remove ${first.title}` },
      ),
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual(
      [],
    );
  });

  it("opens and removes a queued offer from its mobile card", async () => {
    const store = useAnalysisStore.getState();
    store.setDemoAnalysis(firstKey, result);
    store.addToQueue([firstKey]);
    const user = renderWorkspace();
    const list = within(
      await screen.findByRole("list", { name: "Queued offers" }),
    );
    const card = within(list.getByRole("listitem"));
    const heading = card.getByRole("button", {
      name: (name) => name.startsWith(`${first.title} at ${first.company}`),
    });

    expect(
      card.getByText(String(result.result.matchScore)).parentElement,
    ).toHaveTextContent(`${result.result.matchScore} / 100`);
    await user.click(card.getByRole("button", { name: "Show run details" }));
    expect(
      await screen.findByRole("dialog", { name: "Run details" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");

    heading.focus();
    await user.keyboard("{Enter}");
    const drawer = within(
      await screen.findByRole("dialog", { name: first.title }),
    );
    await user.click(drawer.getByRole("button", { name: "Close" }));
    expect(heading).toHaveFocus();

    await user.click(card.getByRole("button", { name: "Details" }));
    await user.click(
      within(
        await screen.findByRole("dialog", { name: first.title }),
      ).getByRole("button", { name: "Close" }),
    );
    await user.click(
      card.getByRole("button", { name: `Remove ${first.title}` }),
    );
    expect(selectActiveQueue(useAnalysisStore.getState()).queuedKeys).toEqual(
      [],
    );
  });
});
