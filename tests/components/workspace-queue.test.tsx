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
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getOffers } from "@/app/api/offers/route";
import Home from "@/app/page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AnalysisRunnerProvider } from "@/features/analysis/context/analysis-runner-context";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import { getOfferKey } from "@/features/offers/filtering";
import { MOCK_OFFERS } from "@/mocks/offers";

vi.mock("@/features/analytics/components/analytics-summary", () => ({
  AnalyticsSummary: () => null,
}));

const [firstOffer, secondOffer] = MOCK_OFFERS;
if (!firstOffer || !secondOffer)
  throw new Error("Expected two offer fixtures.");
const firstKey = getOfferKey(firstOffer);

function renderWorkspace(searchParams: URLSearchParams) {
  history.replaceState(null, "", `/?${searchParams}`);
  const fetchOffers = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((input) =>
      getOffers(new Request(new URL(String(input), location.origin))),
    );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>
        <TooltipProvider>
          <ApiKeyProvider>
            <AnalysisRunnerProvider>
              <Home />
            </AnalysisRunnerProvider>
          </ApiKeyProvider>
        </TooltipProvider>
      </NuqsAdapter>
    </QueryClientProvider>,
  );
  return fetchOffers;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
  history.replaceState(null, "", "/");
});

describe("Workspace queue", () => {
  it("loads filtered offers for the active mode without displaying rows from the other mode", async () => {
    const search = firstOffer.title;
    const fetchOffers = renderWorkspace(new URLSearchParams({ search }));
    const findTable = () => screen.findByRole("table", { name: "Job offers" });
    expect(within(await findTable()).getByText(search)).toBeVisible();

    const liveOffers = Promise.withResolvers<void>();
    fetchOffers.mockImplementation(async (input) => {
      const url = new URL(String(input), location.origin);
      if (url.searchParams.get("mode") === "live") {
        await liveOffers.promise;
        return Response.json({ items: [] });
      }
      return getOffers(new Request(url));
    });

    const store = useAnalysisStore.getState();
    act(() => store.setMode("live"));
    expect(screen.queryAllByText(search)).toHaveLength(0);
    expect(fetchOffers).toHaveBeenCalledWith(
      `/api/offers?${new URLSearchParams({ all: "true", mode: "live", search })}`,
      expect.anything(),
    );
    liveOffers.resolve();
    expect(await screen.findByText("No job offers")).toBeVisible();

    act(() => store.setMode("demo"));
    expect(within(await findTable()).getByText(search)).toBeVisible();
  });

  it("remembers the offers query for navigation back from analysis", async () => {
    const query = new URLSearchParams({
      search: "Developer",
      pageSize: "2",
      page: "2",
    });
    renderWorkspace(query);
    await screen.findByRole("table", { name: "Job offers" });
    expect(useAnalysisStore.getState().lastOffersQuery).toBe(`?${query}`);
  });

  it("toggles a filtered-out offer from its URL and closes back to the filtered list", async () => {
    const user = userEvent.setup();
    renderWorkspace(
      new URLSearchParams({ search: secondOffer.title, offer: firstKey }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: firstOffer.title,
    });
    const drawer = within(dialog);
    const analysisLink = () =>
      drawer.queryByRole("link", { name: "Go to analysis →" });
    expect(analysisLink()).not.toBeInTheDocument();
    await user.click(drawer.getByRole("button", { name: "Add to analysis" }));
    expect(useAnalysisStore.getState().queues.demo.queuedKeys).toEqual([
      firstKey,
    ]);
    expect(analysisLink()).toHaveAttribute("href", "/analysis");
    await user.click(drawer.getByRole("button", { name: "In analysis" }));
    expect(useAnalysisStore.getState().queues.demo.queuedKeys).toEqual([]);
    expect(analysisLink()).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(new URLSearchParams(location.search).has("offer")).toBe(false);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue(secondOffer.title);
  });

  it("adds only unanalyzed filtered offers to the queue", async () => {
    const user = userEvent.setup();
    const successToast = vi.spyOn(toast, "success");
    renderWorkspace(new URLSearchParams({ search: "Developer" }));
    const addFiltered = screen.getByRole("button", {
      name: "Add filtered to analysis",
    });
    await waitFor(() => expect(addFiltered).toBeEnabled());

    await user.click(addFiltered);

    const { queues, demoAnalysesByKey } = useAnalysisStore.getState();
    const { queuedKeys } = queues.demo;
    expect(queuedKeys).toHaveLength(2);
    expect(queuedKeys).toContain(firstKey);
    expect(queuedKeys.every((key) => !demoAnalysesByKey[key])).toBe(true);
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Added 2 unanalyzed offers to analysis (1 already analyzed)",
    );
  });
});

describe("Workspace screening", () => {
  it("screens filtered offers across pages and applies Decision locally", async () => {
    const user = userEvent.setup();
    const fetchOffers = renderWorkspace(
      new URLSearchParams({ search: "Developer", pageSize: "1", page: "2" }),
    );
    const offers = within(
      await screen.findByRole("table", { name: "Job offers" }),
    );
    const toolbar = within(screen.getByRole("region", { name: "Job offers" }));
    const screening = within(
      toolbar.getByRole("region", { name: "AI Decision Filter" }),
    );
    expect(screening.getByText("Demo", { exact: true })).toBeVisible();
    const screenOffers = () =>
      screening.getByRole("button", { name: "Run decision filter" });
    await waitFor(() => expect(screenOffers()).toBeEnabled());

    await user.click(screenOffers());
    expect(
      await screening.findByRole("progressbar", { name: "Screening progress" }),
    ).toHaveAttribute("aria-valuemax", "3");
    expect(screening.getByRole("button", { name: "Cancel" })).toBeEnabled();
    await waitFor(() => expect(screenOffers()).toBeEnabled());
    expect(
      useAnalysisStore.getState().decisionRunners.demo.decisionCompleted,
    ).toBe(3);
    const fetchCount = fetchOffers.mock.calls.length;

    const decisionFilter = within(
      screening.getByRole("group", { name: "Decision" }),
    );
    await user.click(decisionFilter.getByRole("button", { name: "Passed" }));
    expect(offers.getByText("Pass · 83%")).toBeInTheDocument();
    await waitFor(() => {
      const params = new URLSearchParams(location.search);
      expect(params.get("decisionFilter")).toBe("passed");
      expect(params.has("page")).toBe(false);
    });
    expect(fetchOffers).toHaveBeenCalledTimes(fetchCount);

    await user.click(toolbar.getByRole("button", { name: "Clear filters" }));
    expect(decisionFilter.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
