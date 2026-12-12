import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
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
  vi.spyOn(globalThis, "fetch").mockImplementation((input) =>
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
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  window.localStorage.clear();
  history.replaceState(null, "", "/");
});

describe("Workspace queue", () => {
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
    expect(useAnalysisStore.getState().queuedKeys).toEqual([firstKey]);
    expect(analysisLink()).toHaveAttribute("href", "/analysis");
    await user.click(drawer.getByRole("button", { name: "In analysis" }));
    expect(useAnalysisStore.getState().queuedKeys).toEqual([]);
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

    const { queuedKeys, demoAnalysesByKey } = useAnalysisStore.getState();
    expect(queuedKeys).toHaveLength(2);
    expect(queuedKeys).toContain(firstKey);
    expect(queuedKeys.every((key) => !demoAnalysesByKey[key])).toBe(true);
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Added 2 unanalyzed offers to analysis (1 already analyzed)",
    );
  });
});
