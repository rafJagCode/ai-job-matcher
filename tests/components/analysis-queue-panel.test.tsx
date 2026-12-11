import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AnalysisQueuePanel,
  type AnalysisQueuePanelProps,
} from "@/features/analysis/components/analysis-queue-panel";
import { getOfferKey } from "@/features/offers/filtering";
import { MOCK_OFFERS } from "@/mocks/offers";

const [firstOffer, secondOffer] = MOCK_OFFERS;
if (!firstOffer || !secondOffer)
  throw new Error("Expected two offer fixtures.");
const firstKey = getOfferKey(firstOffer);
const secondKey = getOfferKey(secondOffer);
const offersByKey = { [firstKey]: firstOffer, [secondKey]: secondOffer };

function renderQueue(overrides: Partial<AnalysisQueuePanelProps> = {}) {
  function ControlledQueue() {
    const [open, setOpen] = useState(overrides.open ?? false);
    return (
      <AnalysisQueuePanel
        mode="demo"
        hasApiKey={false}
        queuedKeys={[firstKey, secondKey]}
        queueItems={{}}
        offersByKey={offersByKey}
        cachedKeys={new Set([firstKey])}
        cachedCount={1}
        toAnalyzeCount={1}
        batchTotal={0}
        batchSucceeded={0}
        failedCount={0}
        status="idle"
        concurrency={3}
        onConcurrencyChange={vi.fn()}
        onRun={vi.fn()}
        onCancel={vi.fn()}
        onRetryFailed={vi.fn()}
        onClear={vi.fn()}
        onInspectOffer={vi.fn()}
        onRemoveItem={vi.fn()}
        {...overrides}
        open={open}
        onOpenChange={setOpen}
      />
    );
  }
  return render(<ControlledQueue />);
}

afterEach(cleanup);

describe("AnalysisQueuePanel", () => {
  it("hides the trigger for an empty idle queue", () => {
    renderQueue({ queuedKeys: [], cachedCount: 0, toAnalyzeCount: 0 });

    expect(
      screen.queryByRole("button", { name: /^Queue/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens a bottom sheet with queued offers, progress, and per-offer actions", async () => {
    const user = userEvent.setup();
    const onInspectOffer = vi.fn();
    const onRemoveItem = vi.fn();
    const onCancel = vi.fn();
    renderQueue({
      status: "running",
      batchSucceeded: 2,
      batchTotal: 4,
      failedCount: 1,
      queueItems: {
        [firstKey]: { offerKey: firstKey, status: "running", error: null },
        [secondKey]: {
          offerKey: secondKey,
          status: "error",
          error: "Rate limit reached.",
        },
      },
      onInspectOffer,
      onRemoveItem,
      onCancel,
    });

    const trigger = screen.getByRole("button", {
      name: "Queue (2)",
      expanded: false,
    });
    expect(trigger).toHaveClass("fixed", "bottom-4", "right-4", "z-40");
    expect(within(trigger).getByText("1 failed")).toBeVisible();
    expect(trigger.querySelector("progress")).toHaveValue(50);

    await user.click(trigger);
    const sheet = screen.getByRole("dialog", { name: "Analysis queue" });
    expect(sheet).toHaveAttribute("data-side", "bottom");
    expect(sheet).toHaveClass("max-h-[65vh]");
    const queue = within(sheet);
    expect(queue.getByText("2 queued · 1 cached · 1 to analyze")).toBeVisible();
    expect(
      queue.getByRole("progressbar", {
        name: "Analysis queue progress",
        value: { now: 50 },
      }),
    ).toBeVisible();

    const [running, failed] = queue.getAllByRole("listitem");
    if (!running || !failed) throw new Error("Expected two queue rows.");

    expect(within(running).getByText(firstOffer.title)).toBeVisible();
    expect(within(running).getByText(firstOffer.company)).toBeVisible();
    expect(within(running).getByText("Analyzing...")).toBeVisible();
    expect(within(failed).getByText(secondOffer.title)).toBeVisible();
    expect(within(failed).getByText("Failed", { exact: true })).toBeVisible();
    expect(within(failed).getByText("Rate limit reached.")).toBeVisible();
    await user.click(within(running).getByRole("button", { name: "Details" }));
    await user.click(
      within(failed).getByRole("button", {
        name: `Remove ${secondOffer.title}`,
      }),
    );
    await user.click(queue.getByRole("button", { name: "Cancel" }));

    expect(onInspectOffer).toHaveBeenCalledExactlyOnceWith(firstKey);
    expect(onRemoveItem).toHaveBeenCalledExactlyOnceWith(secondKey);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps the completion message visible when the last offer leaves the queue", () => {
    renderQueue({
      open: true,
      queuedKeys: [],
      cachedCount: 0,
      toAnalyzeCount: 0,
      status: "completed",
    });

    expect(screen.getByText("All queued offers analyzed!")).toBeVisible();
  });

  it("shows Live warnings and blocks uncached runs without an API key", async () => {
    const user = userEvent.setup();
    const onOpenConfig = vi.fn();
    renderQueue({ open: true, mode: "live", toAnalyzeCount: 10, onOpenConfig });

    expect(
      screen.getByText("Live analysis requires an OpenRouter API key."),
    ).toBeVisible();
    expect(screen.getByText("Large batch: 10 API requests")).toBeVisible();
    expect(screen.getByRole("button", { name: "Run analysis" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Configure key" }));

    expect(onOpenConfig).toHaveBeenCalledTimes(1);
  });

  it("shows cancellation progress and runs the remaining offers", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    renderQueue({
      open: true,
      status: "cancelled",
      batchSucceeded: 2,
      batchTotal: 4,
      queueItems: {
        [secondKey]: { offerKey: secondKey, status: "cancelled", error: null },
      },
      onRun,
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Cancelled (2 / 4 completed)",
    );
    expect(screen.getByText("Cancelled", { exact: true })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Run remaining" }));

    expect(onRun).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Clear queue" })).toBeVisible();
  });

  it("shows a red Live error and lets the user retry or configure the key", async () => {
    const user = userEvent.setup();
    const onRetryFailed = vi.fn();
    const onOpenConfig = vi.fn();
    const errorMessage = "OpenRouter rejected the API key.";
    renderQueue({
      open: true,
      mode: "live",
      hasApiKey: true,
      status: "completed",
      batchSucceeded: 2,
      failedCount: 1,
      queueItems: {
        [secondKey]: {
          offerKey: secondKey,
          status: "error",
          error: errorMessage,
        },
      },
      errorMessage,
      onRetryFailed,
      onOpenConfig,
    });

    const alert = screen.getByRole("alert");
    expect(alert).toBeVisible();
    expect(alert).toHaveClass("text-destructive");
    expect(alert).toHaveTextContent("2 succeeded · 1 failed");
    expect(alert).toHaveTextContent(errorMessage);
    await user.click(screen.getByRole("button", { name: "Retry failed" }));
    await user.click(
      within(alert).getByRole("button", { name: "Configure key" }),
    );

    expect(onRetryFailed).toHaveBeenCalledTimes(1);
    expect(onOpenConfig).toHaveBeenCalledTimes(1);
  });
});
