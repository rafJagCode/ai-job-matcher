import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AnalysisQueuePanel,
  type AnalysisQueuePanelProps,
} from "@/features/analysis/components/analysis-queue-panel";

function renderQueue(overrides: Partial<AnalysisQueuePanelProps> = {}) {
  return render(
    <AnalysisQueuePanel
      mode="demo"
      hasApiKey={false}
      totalCount={4}
      cachedCount={1}
      toAnalyzeCount={3}
      completedCount={0}
      failedCount={0}
      status="idle"
      concurrency={3}
      isCollapsed={false}
      onCollapsedChange={vi.fn()}
      onConcurrencyChange={vi.fn()}
      onRun={vi.fn()}
      onCancel={vi.fn()}
      onRetryFailed={vi.fn()}
      onClear={vi.fn()}
      {...overrides}
    />,
  );
}

afterEach(cleanup);

describe("AnalysisQueuePanel", () => {
  it("renders nothing for an empty idle queue", () => {
    const { container } = renderQueue({
      totalCount: 0,
      cachedCount: 0,
      toAnalyzeCount: 0,
      status: "idle",
    });

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the cached and uncached counts", () => {
    renderQueue();

    expect(screen.getByText("1 cached · 3 to analyze")).toBeInTheDocument();
  });

  it("warns when Live analysis needs an API key and opens configuration", async () => {
    const user = userEvent.setup();
    const onOpenConfig = vi.fn();
    renderQueue({ mode: "live", hasApiKey: false, onOpenConfig });

    expect(
      screen.getByText("Live analysis requires an OpenRouter API key."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run analysis" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Set API key" }));

    expect(onOpenConfig).toHaveBeenCalledTimes(1);
  });

  it("warns when a Live batch with an API key needs at least ten requests", () => {
    renderQueue({
      mode: "live",
      hasApiKey: true,
      totalCount: 12,
      cachedCount: 2,
      toAnalyzeCount: 10,
    });

    expect(
      screen.getByText("Large batch: 10 API requests"),
    ).toBeInTheDocument();
  });

  it("requests collapse from the expanded panel", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    renderQueue({ onCollapsedChange });

    const collapse = screen.getByRole("button", {
      name: "Collapse analysis queue",
      expanded: true,
    });
    await user.click(collapse);

    expect(onCollapsedChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("shows the title and progress in the compact panel and requests expansion", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    renderQueue({ isCollapsed: true, onCollapsedChange });

    const queue = within(
      screen.getByRole("region", { name: "Analysis queue" }),
    );
    expect(
      queue.getByRole("heading", { name: "Analysis queue" }),
    ).toBeVisible();
    expect(
      queue.getByRole("progressbar", { name: "Analysis queue progress" }),
    ).toBeVisible();
    expect(
      queue.queryByRole("button", { name: "Run analysis" }),
    ).not.toBeInTheDocument();
    await user.click(
      queue.getByRole("button", {
        name: "Expand analysis queue",
        expanded: false,
      }),
    );

    expect(onCollapsedChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("shows progress while running and cancels on request", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderQueue({ status: "running", completedCount: 2, onCancel });

    expect(screen.getByText("2 / 4")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: "Analysis queue progress",
        value: { now: 50 },
      }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows how many offers finished before cancellation and runs the remaining offers", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    renderQueue({
      status: "cancelled",
      completedCount: 2,
      failedCount: 1,
      onRun,
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Cancelled (2 / 4 completed)",
    );
    await user.click(screen.getByRole("button", { name: "Run remaining" }));

    expect(onRun).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Retry failed" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Clear" })).toBeVisible();
  });

  it("shows the Live error and lets the user retry or configure the key", async () => {
    const user = userEvent.setup();
    const onRetryFailed = vi.fn();
    const onOpenConfig = vi.fn();
    const errorMessage = "OpenRouter rejected the API key.";
    renderQueue({
      mode: "live",
      hasApiKey: true,
      status: "completed",
      completedCount: 2,
      failedCount: 1,
      errorMessage,
      onRetryFailed,
      onOpenConfig,
    });

    const alert = screen.getByRole("alert");
    expect(alert).toBeVisible();
    expect(alert).toHaveTextContent("2 succeeded · 1 failed");
    expect(alert).toHaveTextContent(errorMessage);
    await user.click(screen.getByRole("button", { name: "Retry failed" }));
    await user.click(screen.getByRole("button", { name: "Configure key" }));

    expect(onRetryFailed).toHaveBeenCalledTimes(1);
    expect(onOpenConfig).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Clear" })).toBeVisible();
  });

  it("shows the failed count in the collapsed indicator", () => {
    renderQueue({ status: "completed", failedCount: 1, isCollapsed: true });

    expect(screen.getByText("1 failed")).toBeVisible();
  });
});
