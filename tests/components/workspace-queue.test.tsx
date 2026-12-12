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
const secondKey = getOfferKey(secondOffer);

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
  it("inspects a filtered-out queued offer and returns to the queue on browser Back", async () => {
    const user = userEvent.setup();
    useAnalysisStore.getState().addToQueue([firstKey]);
    renderWorkspace(new URLSearchParams({ search: secondOffer.title }));

    await user.click(await screen.findByRole("button", { name: "Queue (1)" }));
    const queue = await screen.findByRole("dialog", { name: "Analysis queue" });
    expect(await within(queue).findByText(firstOffer.company)).toBeVisible();
    await user.click(within(queue).getByRole("button", { name: "Details" }));
    expect(
      await screen.findByRole("dialog", { name: firstOffer.title }),
    ).toBeVisible();
    expect(queue).not.toBeInTheDocument();

    await waitFor(() => {
      expect(new URLSearchParams(location.search).get("offer")).toBe(firstKey);
    });
    await act(async () => {
      const navigated = new Promise((resolve) =>
        window.addEventListener("popstate", resolve, { once: true }),
      );
      history.back();
      await navigated;
    });

    expect(
      await screen.findByRole("dialog", { name: "Analysis queue" }),
    ).toBeVisible();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(new URLSearchParams(location.search).has("offer")).toBe(false);
  });

  it("returns to the originating offer on Escape and gives a newly inspected offer its own return target", async () => {
    const user = userEvent.setup();
    useAnalysisStore.getState().addToQueue([firstKey, secondKey]);
    renderWorkspace(new URLSearchParams({ offer: firstKey }));

    const findOffer = () =>
      screen.findByRole("dialog", { name: firstOffer.title });
    const findQueue = () =>
      screen.findByRole("dialog", { name: "Analysis queue" });
    await user.click(
      within(await findOffer()).getByRole("button", { name: "Queue (2)" }),
    );
    expect(await findQueue()).toBeVisible();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await user.keyboard("{Escape}");
    const originalOffer = await findOffer();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);

    await user.click(
      within(originalOffer).getByRole("button", { name: "Queue (2)" }),
    );
    const secondRow = within(await findQueue())
      .getAllByRole("listitem")
      .find((row) => within(row).queryByText(secondOffer.title));
    if (!secondRow) throw new Error("Expected the second queued offer.");
    await user.click(
      within(secondRow).getByRole("button", { name: "Details" }),
    );
    const secondDrawer = await screen.findByRole("dialog", {
      name: secondOffer.title,
    });
    await user.click(
      within(secondDrawer).getByRole("button", { name: "Close" }),
    );

    expect(await findQueue()).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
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
      "Added 2 unanalyzed offers to queue (1 already analyzed)",
    );
  });
});
