import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_DECISION_MODEL_ID } from "@/features/analysis/constants";
import { OffersFilters } from "@/features/offers/components/offers-filters";
import { OfferFiltersSchema } from "@/features/offers/schemas";

afterEach(cleanup);

function renderFilters(
  overrides: Partial<ComponentProps<typeof OffersFilters>>,
) {
  return render(
    <OffersFilters
      filters={OfferFiltersSchema.parse({})}
      sortBy="publishedAt"
      sortDir="desc"
      totalFiltered={12}
      availableLocations={[]}
      availableSkills={[]}
      onFiltersChange={vi.fn()}
      onSortChange={vi.fn()}
      onResetFilters={vi.fn()}
      onAddFilteredToQueue={vi.fn()}
      pendingQueuedCount={0}
      onClearPending={vi.fn()}
      areFilteredActionsDisabled={false}
      mode="demo"
      decisionModelId={DEFAULT_DECISION_MODEL_ID}
      onRunDecisionScreening={vi.fn()}
      onCancelDecisionScreening={vi.fn()}
      onOpenConfig={vi.fn()}
      decisionStatus="idle"
      decisionTotal={0}
      decisionCompleted={0}
      decisionPassed={0}
      decisionFailed={0}
      decisionLastError={null}
      decisionNeedsKeyConfiguration={false}
      {...overrides}
    />,
  );
}

it("clears pending offers only after confirming", async () => {
  const onClearPending = vi.fn();
  const user = userEvent.setup();
  renderFilters({ pendingQueuedCount: 5, onClearPending });

  const trigger = screen.getByRole("button", { name: "Clear pending (5)" });
  await user.click(trigger);
  const dialog = await screen.findByRole("alertdialog", {
    name: "Clear pending offers?",
  });
  expect(dialog).toHaveAccessibleDescription(
    "Remove 5 queued, unanalyzed offers from the analysis list? Already analyzed offers will stay on the list.",
  );
  expect(onClearPending).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(onClearPending).not.toHaveBeenCalled();

  await user.click(trigger);
  await user.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Clear pending",
    }),
  );
  expect(onClearPending).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("warns and disables Live decision screening when an API key is missing", async () => {
  const onOpenConfig = vi.fn();
  const user = userEvent.setup();
  renderFilters({ mode: "live", hasApiKey: false, onOpenConfig });

  const warning = screen.getByRole("status");
  expect(warning).toHaveTextContent(
    "Live decision screening requires an OpenRouter API key.",
  );
  expect(warning.parentElement).toHaveClass(
    "border-amber-500/40",
    "bg-amber-500/10",
    "dark:text-amber-300",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Run decision filter" }),
  ).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Configure key" }));
  expect(onOpenConfig).toHaveBeenCalledTimes(1);
});

it("enables Live decision screening with an API key and a filtered offer", () => {
  renderFilters({ mode: "live", hasApiKey: true, totalFiltered: 1 });

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Configure key" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Run decision filter" }),
  ).toBeEnabled();
});

it("shows a runtime alert if OpenRouter rejects a configured key", () => {
  renderFilters({
    mode: "live",
    hasApiKey: true,
    decisionFailed: 1,
    decisionLastError: "OpenRouter rejected the API key.",
    decisionNeedsKeyConfiguration: true,
  });

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "OpenRouter rejected the API key.",
  );
  expect(screen.getByRole("button", { name: "Configure key" })).toBeVisible();
});
