import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getOffers } from "@/app/api/offers/route";
import Home from "@/app/page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiKeyProvider } from "@/features/analysis/context/api-key-context";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import { getOfferKey } from "@/features/offers/filtering";
import { MOCK_OFFERS } from "@/mocks/offers";

vi.mock("@/features/analytics/components/analytics-summary", () => ({
  AnalyticsSummary: () => null,
}));

const [firstOffer] = MOCK_OFFERS;
if (!firstOffer) throw new Error("Expected an offer fixture.");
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
            <Home />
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
  it("adds only unanalyzed filtered offers to the queue", async () => {
    const user = userEvent.setup();
    const successToast = vi.spyOn(toast, "success");
    renderWorkspace(new URLSearchParams({ search: "Developer" }));
    const addFiltered = screen.getByRole("button", {
      name: "Add filtered to queue",
    });
    await waitFor(() => expect(addFiltered).toBeEnabled());

    await user.click(addFiltered);

    const { queuedKeys, demoAnalysesByKey } = useAnalysisStore.getState();
    expect(queuedKeys).toHaveLength(2);
    expect(queuedKeys).toContain(firstKey);
    expect(queuedKeys.every((key) => !demoAnalysesByKey[key])).toBe(true);
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Added 2 unanalyzed offers to queue (1 already analyzed)",
    );
  });
});
