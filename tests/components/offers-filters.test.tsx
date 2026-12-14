import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_DECISION_MODEL_ID } from "@/features/analysis/constants";
import { OffersFilters } from "@/features/offers/components/offers-filters";
import { OfferFiltersSchema } from "@/features/offers/schemas";

afterEach(cleanup);

it("clears pending offers only after confirming", async () => {
  const onClearPending = vi.fn();
  const user = userEvent.setup();
  render(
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
      pendingQueuedCount={5}
      onClearPending={onClearPending}
      areFilteredActionsDisabled={false}
      mode="demo"
      decisionModelId={DEFAULT_DECISION_MODEL_ID}
      onRunDecisionScreening={vi.fn()}
      onCancelDecisionScreening={vi.fn()}
      onConfigureKey={vi.fn()}
      decisionStatus="idle"
      decisionTotal={0}
      decisionCompleted={0}
      decisionPassed={0}
      decisionFailed={0}
      decisionLastError={null}
      decisionNeedsKeyConfiguration={false}
    />,
  );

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
