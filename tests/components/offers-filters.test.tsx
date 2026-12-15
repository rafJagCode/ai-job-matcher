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
      decisionLastErrorCode={null}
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

  const runButton = screen.getByRole("button", { name: "Run decision filter" });
  const warning = screen.getByRole("status");
  expect(warning).toHaveTextContent("API key required.");
  expect(runButton.nextElementSibling).toBe(warning.parentElement);
  expect(warning.parentElement).toHaveClass(
    "inline-flex",
    "border-amber-500/40",
    "bg-amber-500/10",
    "dark:text-amber-300",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(runButton).toBeDisabled();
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
    decisionLastErrorCode: "INVALID_API_KEY",
  });

  const runButton = screen.getByRole("button", { name: "Run decision filter" });
  const alert = screen.getByRole("alert");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(alert).toHaveTextContent("OpenRouter rejected the API key.");
  expect(runButton.nextElementSibling).toBe(alert.parentElement);
  expect(alert.parentElement).toHaveClass(
    "inline-flex",
    "border-destructive/50",
    "bg-destructive/10",
  );
  expect(screen.getByRole("button", { name: "Configure key" })).toBeVisible();
});

it.each([
  ["RATE_LIMITED", "Too many requests. Please wait and try again."],
  ["NETWORK_ERROR", "Could not connect to OpenRouter."],
])("shows a runtime alert without a key action for %s", (code, message) => {
  renderFilters({
    mode: "live",
    hasApiKey: true,
    decisionFailed: 1,
    decisionLastError: message,
    decisionLastErrorCode: code,
  });

  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(message);
  expect(alert.parentElement).toHaveClass("bg-destructive/10");
  expect(
    screen.queryByRole("button", { name: "Configure key" }),
  ).not.toBeInTheDocument();
});

it("keeps a failure with no error message beside Cancel during screening", () => {
  renderFilters({
    decisionStatus: "running",
    decisionTotal: 2,
    decisionFailed: 1,
  });

  const cancelButton = screen.getByRole("button", { name: "Cancel" });
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Decision screening failed.");
  expect(cancelButton.nextElementSibling).toBe(alert.parentElement);
  expect(
    screen.getByRole("progressbar", { name: "Screening progress" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Configure key" }),
  ).not.toBeInTheDocument();
});
