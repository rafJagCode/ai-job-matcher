import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalysisWorkspace } from "@/features/analysis/components/analysis-workspace";
import { GlobalByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import { AnalysisRunnerProvider } from "@/features/analysis/context/analysis-runner-context";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import * as demo from "@/features/analysis/demo-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import { getOfferKey } from "@/features/offers/filtering";
import { formatOfferSalary } from "@/features/offers/salary";
import { DEMO_ANALYSES } from "@/mocks/demo-analyses";
import { MOCK_OFFERS } from "@/mocks/offers";

const [first, second] = MOCK_OFFERS;
if (!first || !second) throw new Error("Expected two offer fixtures.");
const firstKey = getOfferKey(first);
const secondKey = getOfferKey(second);
const result = DEMO_ANALYSES[firstKey];
const secondResult = DEMO_ANALYSES[secondKey];
if (!result || !secondResult) throw new Error("Expected demo results.");

function renderWorkspace() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    if (input === "/api/offers?all=true")
      return Response.json({ items: MOCK_OFFERS });
    if (input === "/api/analyze/status")
      return Response.json({ cached: {}, uncachedKeys: [] });
    throw new Error(`Unexpected request to ${input}`);
  });
  render(
    <QueryClientProvider client={client}>
      <ApiKeyProvider>
        <AnalysisRunnerProvider>
          <GlobalByokKeyDialog />
          <AnalysisWorkspace />
        </AnalysisRunnerProvider>
      </ApiKeyProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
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
        name: `${result.result.matchScore} / 100`,
      }),
    ).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    expect(useAnalysisStore.getState().queuedKeys).toEqual([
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
    await user.click(screen.getByRole("button", { name: "Clear completed" }));
    expect(useAnalysisStore.getState().queuedKeys).toEqual([secondKey]);
    expect(screen.queryByText(first.title)).not.toBeInTheDocument();
    expect(screen.getByText(second.title)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(useAnalysisStore.getState().queuedKeys).toEqual([]);
    expect(screen.getByRole("link", { name: "Browse offers" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("opens the shared key dialog from a Live API alert even without individual failures", async () => {
    const store = useAnalysisStore.getState();
    store.setMode("live");
    store.setLastError("OpenRouter rejected the API key.");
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

  it("opens details locally, analyzes and toggles the offer, then removes it from the table", async () => {
    useAnalysisStore.getState().addToQueue([firstKey]);
    const simulate = vi
      .spyOn(demo, "runDemoOfferSimulation")
      .mockResolvedValue(result);
    const user = renderWorkspace();
    const url = location.href;
    await user.click(await screen.findByRole("button", { name: "Details" }));
    const drawer = within(
      await screen.findByRole("dialog", { name: first.title }),
    );
    expect(location.href).toBe(url);
    await user.click(drawer.getByRole("button", { name: "In analysis" }));
    expect(useAnalysisStore.getState().queuedKeys).toEqual([]);
    await user.click(drawer.getByRole("button", { name: "Add to analysis" }));
    expect(useAnalysisStore.getState().queuedKeys).toEqual([firstKey]);
    const [analyze] = drawer.getAllByRole("button", { name: "Analyze offer" });
    if (!analyze) throw new Error("Expected an Analyze offer button.");
    await user.click(analyze);
    expect(simulate).toHaveBeenCalledExactlyOnceWith(
      firstKey,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(drawer.getByText(result.result.reasoning)).toBeVisible();
    await user.click(drawer.getByRole("button", { name: "Close" }));
    await user.click(
      screen.getByRole("button", { name: `Remove ${first.title}` }),
    );
    expect(useAnalysisStore.getState().queuedKeys).toEqual([]);
  });
});
