"use client";

import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Layers,
  Play,
  TriangleAlert,
  X,
} from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AiMode } from "@/features/analysis/types";
import { cn } from "@/lib/utils";

export type AnalysisQueuePanelProps = {
  mode: AiMode;
  hasApiKey: boolean;
  totalCount: number;
  cachedCount: number;
  toAnalyzeCount: number;
  /** Number of successful analyses. */
  completedCount: number;
  batchTotal?: number;
  failedCount: number;
  errorMessage?: string | null;
  status: "idle" | "running" | "completed" | "cancelled";
  concurrency: number;
  isCollapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onConcurrencyChange: (concurrency: number) => void;
  onRun: () => void;
  onCancel: () => void;
  onRetryFailed: () => void;
  onClear: () => void;
  onOpenConfig?: () => void;
};

const concurrencyOptions = [1, 2, 3, 4, 5];

export function AnalysisQueuePanel({
  mode,
  hasApiKey,
  totalCount,
  cachedCount,
  toAnalyzeCount,
  completedCount,
  batchTotal = totalCount,
  failedCount,
  errorMessage,
  status,
  concurrency,
  isCollapsed,
  onCollapsedChange,
  onConcurrencyChange,
  onRun,
  onCancel,
  onRetryFailed,
  onClear,
  onOpenConfig,
}: AnalysisQueuePanelProps) {
  const concurrencyId = useId();
  const isIdle = status === "idle";
  const isRunning = status === "running";
  const isCancelled = status === "cancelled";
  const hasError = failedCount > 0 || Boolean(errorMessage);
  const showIdleControls = isIdle && !hasError;

  if (totalCount === 0 && isIdle) return null;

  const needsApiKey = mode === "live" && !hasApiKey && toAnalyzeCount > 0;
  const progress = batchTotal > 0 ? (completedCount / batchTotal) * 100 : 0;
  const progressCount = `${completedCount} / ${batchTotal}`;
  const progressBar = (
    <Progress
      aria-label="Analysis queue progress"
      value={progress}
      className={cn(
        "motion-reduce:[&_[data-slot=progress-indicator]]:transition-none",
        isCollapsed && "min-w-8 flex-1 sm:w-16 sm:flex-none",
        isRunning &&
          "motion-safe:[&_[data-slot=progress-indicator]]:duration-300 motion-safe:[&_[data-slot=progress-track]]:animate-pulse",
      )}
    />
  );

  return (
    <section
      aria-label="Analysis queue"
      className={cn(
        "fixed bottom-4 left-1/2 z-40 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 border bg-card/95 text-card-foreground shadow-lg backdrop-blur-md",
        isCollapsed ? "rounded-full py-1.5 pr-2 pl-3.5" : "rounded-xl p-3",
        hasError && "border-destructive/60",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1.5">
          {isCollapsed && hasError ? (
            <AlertCircle
              aria-hidden="true"
              className="size-4 shrink-0 text-destructive"
            />
          ) : (
            <Layers
              aria-hidden="true"
              className="size-4 shrink-0 text-amber-700 dark:text-primary"
            />
          )}
          <h2 className="text-sm font-semibold">
            {isRunning && !isCollapsed
              ? "Analyzing offers..."
              : "Analysis queue"}
          </h2>
          {isCollapsed && hasError ? (
            <Badge variant="destructive" className="tabular-nums">
              {failedCount > 0 ? `${failedCount} failed` : "Error"}
            </Badge>
          ) : (
            (isIdle || isRunning || isCollapsed) && (
              <Badge
                variant="secondary"
                className="rounded-sm border-border px-1.5 font-mono text-[0.6875rem] tabular-nums"
              >
                {isIdle ? totalCount : progressCount}
              </Badge>
            )
          )}
        </div>

        {isCollapsed && progressBar}
        {!isCollapsed && isIdle && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {cachedCount} cached · {toAnalyzeCount} to analyze
          </p>
        )}
        {!isCollapsed &&
          (isCancelled || (status === "completed" && !hasError)) && (
            <p
              className="text-xs text-muted-foreground tabular-nums"
              role="status"
            >
              {isCancelled
                ? `Cancelled (${progressCount} completed)`
                : `${completedCount} succeeded · ${failedCount} failed`}
            </p>
          )}

        <div
          className={cn(
            "ml-auto flex flex-wrap items-center gap-1",
            !isCollapsed && "max-sm:w-full max-sm:gap-0.5",
          )}
        >
          {!isCollapsed && showIdleControls && (
            <>
              <div className="mr-1 flex items-center gap-1.5 text-xs font-medium max-sm:mr-0 max-sm:gap-1">
                <label htmlFor={concurrencyId} className="cursor-pointer">
                  Concurrency
                </label>
                <Select<number>
                  value={concurrency}
                  onValueChange={(value) => {
                    if (value !== null) onConcurrencyChange(value);
                  }}
                >
                  <SelectTrigger
                    id={concurrencyId}
                    size="sm"
                    className="h-7 gap-0.5 px-1.5 text-xs max-sm:gap-0 max-sm:px-1 max-sm:[&_svg]:size-3"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    side="top"
                    align="end"
                    alignItemWithTrigger={false}
                    className="min-w-16"
                  >
                    {concurrencyOptions.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                className="h-9 border-amber-700/25 max-sm:gap-1 max-sm:px-2 max-sm:text-xs max-sm:[&_svg]:size-3.5"
                disabled={
                  needsApiKey || (toAnalyzeCount === 0 && cachedCount === 0)
                }
                onClick={onRun}
              >
                <Play aria-hidden="true" />
                Run analysis
              </Button>
            </>
          )}
          {!isCollapsed && isRunning && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {!isCollapsed && !isRunning && !showIdleControls && (
            <>
              {isCancelled && (
                <Button
                  type="button"
                  className="border-amber-500/30 bg-amber-500/15 text-amber-900 hover:bg-amber-500/25 dark:text-amber-200"
                  disabled={needsApiKey}
                  onClick={onRun}
                >
                  <Play aria-hidden="true" />
                  Run remaining
                </Button>
              )}
              {hasError && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={failedCount === 0}
                  onClick={onRetryFailed}
                >
                  Retry failed
                </Button>
              )}
              {hasError && mode === "live" && onOpenConfig && (
                <Button type="button" variant="outline" onClick={onOpenConfig}>
                  Configure key
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={onClear}>
                Clear
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn("ml-auto", !isCollapsed && isIdle && "max-sm:size-6")}
            aria-expanded={!isCollapsed}
            aria-label={
              isCollapsed ? "Expand analysis queue" : "Collapse analysis queue"
            }
            onClick={() => onCollapsedChange(!isCollapsed)}
          >
            {isCollapsed ? (
              <ChevronUp aria-hidden="true" />
            ) : (
              <ChevronDown aria-hidden="true" />
            )}
          </Button>
          {!isCollapsed && showIdleControls && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="max-sm:size-6"
              aria-label="Clear queue"
              onClick={onClear}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {!isCollapsed && hasError && (
        <div
          role="alert"
          className="mt-2 flex items-start gap-1.5 rounded-md border border-destructive/60 bg-destructive/10 px-2 py-1.5 text-xs"
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0 text-destructive"
          />
          <div className="min-w-0 wrap-break-word">
            <p className="font-semibold tabular-nums">
              {completedCount} succeeded · {failedCount} failed
            </p>
            {errorMessage && <p>{errorMessage}</p>}
          </div>
        </div>
      )}
      {!isCollapsed && !isIdle && <div className="mt-2">{progressBar}</div>}
      {!isCollapsed && !hasError && (isIdle || isCancelled) && needsApiKey && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-xs text-amber-900 dark:text-amber-200">
          <p className="flex flex-1 items-center gap-1.5">
            <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
            Live analysis requires an OpenRouter API key.
          </p>
          {onOpenConfig && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onOpenConfig}
            >
              Set API key
            </Button>
          )}
        </div>
      )}
      {!isCollapsed &&
        showIdleControls &&
        !needsApiKey &&
        mode === "live" &&
        toAnalyzeCount >= 10 && (
          <Badge
            variant="outline"
            className="mt-2 border-amber-500/25 bg-amber-500/10 text-amber-900 dark:text-amber-200"
          >
            <TriangleAlert aria-hidden="true" />
            Large batch: {toAnalyzeCount} API requests
          </Badge>
        )}
    </section>
  );
}
