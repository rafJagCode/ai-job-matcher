"use client";

import {
  AlertCircle,
  CheckCircle2,
  ListTodo,
  LoaderCircle,
  Play,
  TriangleAlert,
  X,
} from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { CompanyAvatar } from "@/features/offers/components/company-avatar";
import { sourceNames } from "@/features/offers/components/offer-display";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";
import { cn } from "@/lib/utils";
import { MAX_ANALYSIS_CONCURRENCY } from "../constants";
import type { AnalysisRunnerStatus } from "../store/analysis-store";
import type { AiMode, AnalysisQueueItem } from "../types";

export type AnalysisQueuePanelProps = {
  mode: AiMode;
  hasApiKey: boolean;
  queuedKeys: OfferKey[];
  queueItems: Record<string, AnalysisQueueItem>;
  offersByKey: Record<string, UnifiedOffer>;
  cachedKeys: ReadonlySet<string>;
  cachedCount: number;
  toAnalyzeCount: number;
  batchTotal: number;
  batchSucceeded: number;
  failedCount: number;
  errorMessage?: string | null;
  status: AnalysisRunnerStatus;
  concurrency: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConcurrencyChange: (concurrency: number) => void;
  onRun: () => void;
  onCancel: () => void;
  onRetryFailed: () => void;
  onClear: () => void;
  onInspectOffer: (offerKey: OfferKey) => void;
  onRemoveItem: (offerKey: OfferKey) => void;
  onOpenConfig?: () => void;
};

const concurrencyOptions = Array.from(
  { length: MAX_ANALYSIS_CONCURRENCY },
  (_, index) => index + 1,
);

function QueueItemStatus({
  item,
  cached,
}: {
  item: AnalysisQueueItem | undefined;
  cached: boolean;
}) {
  if (item?.status === "error") {
    return (
      <div className="space-y-1">
        <Badge variant="destructive">Failed</Badge>
        {item.error && (
          <p className="text-xs wrap-anywhere text-destructive">{item.error}</p>
        )}
      </div>
    );
  }
  if (item?.status === "running") {
    return (
      <Badge variant="outline">
        <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
        Analyzing...
      </Badge>
    );
  }
  if (item?.status === "cancelled") {
    return <Badge variant="outline">Cancelled</Badge>;
  }
  return <Badge variant="secondary">{cached ? "Cached" : "Queued"}</Badge>;
}

export function AnalysisQueuePanel({
  mode,
  hasApiKey,
  queuedKeys,
  queueItems,
  offersByKey,
  cachedKeys,
  cachedCount,
  toAnalyzeCount,
  batchTotal,
  batchSucceeded,
  failedCount,
  errorMessage,
  status,
  concurrency,
  open,
  onOpenChange,
  onConcurrencyChange,
  onRun,
  onCancel,
  onRetryFailed,
  onClear,
  onInspectOffer,
  onRemoveItem,
  onOpenConfig,
}: AnalysisQueuePanelProps) {
  const concurrencyId = useId();
  const triggerStatusId = useId();
  const totalCount = queuedKeys.length;
  const isRunning = status === "running";
  const isCancelled = status === "cancelled";
  const hasError = failedCount > 0 || Boolean(errorMessage);
  const showTrigger = totalCount > 0 || isRunning || failedCount > 0;
  const missingKey = mode === "live" && !hasApiKey;
  const needsApiKey = missingKey && toAnalyzeCount > 0;
  const pendingKeys = queuedKeys.filter(
    (key) => queueItems[key]?.status !== "error",
  );
  const progress = batchTotal > 0 ? (batchSucceeded / batchTotal) * 100 : 0;
  const progressCount = `${batchSucceeded} / ${batchTotal}`;
  const warningClass =
    "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {showTrigger && (
        <>
          <SheetTrigger asChild>
            <Button
              type="button"
              size="lg"
              className="fixed right-4 bottom-4 z-40 gap-2 rounded-full border border-primary-foreground/10 px-4 shadow-lg"
              aria-describedby={
                isRunning || failedCount > 0 ? triggerStatusId : undefined
              }
            >
              <ListTodo aria-hidden="true" />
              <span className="tabular-nums">Queue ({totalCount})</span>
              {isRunning && (
                <progress
                  aria-hidden="true"
                  value={progress}
                  max={100}
                  className="h-1 w-12 appearance-none overflow-hidden rounded-full bg-primary-foreground/25 [&::-moz-progress-bar]:bg-primary-foreground [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-primary-foreground"
                />
              )}
              {failedCount > 0 && (
                <Badge
                  aria-hidden="true"
                  variant="destructive"
                  className="bg-destructive text-white tabular-nums"
                >
                  {failedCount} failed
                </Badge>
              )}
            </Button>
          </SheetTrigger>
          <span id={triggerStatusId} className="sr-only">
            {isRunning && `${progressCount} analyzed. `}
            {failedCount > 0 && `${failedCount} failed.`}
          </span>
        </>
      )}

      <SheetContent
        side="bottom"
        className="max-h-[65vh] gap-0 rounded-t-xl motion-reduce:animate-none data-closed:animate-none"
      >
        <SheetHeader className="mx-auto w-full max-w-5xl shrink-0 px-4 pt-4 pr-16 pb-3 text-left sm:px-6 sm:pr-16">
          <SheetTitle className="text-lg font-semibold">
            Analysis queue
          </SheetTitle>
          <SheetDescription className="tabular-nums">
            {totalCount} queued · {cachedCount} cached · {toAnalyzeCount} to
            analyze
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain border-t">
          <div className="mx-auto w-full max-w-5xl space-y-3 px-4 py-4 sm:px-6">
            {hasError && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-destructive"
              >
                <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <p className="font-semibold tabular-nums">
                    {batchSucceeded} succeeded · {failedCount} failed
                  </p>
                  {errorMessage && <p>{errorMessage}</p>}
                </div>
                {mode === "live" && onOpenConfig && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onOpenConfig}
                  >
                    Configure key
                  </Button>
                )}
              </div>
            )}
            {needsApiKey && (
              <div className={warningClass}>
                <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                <p className="flex-1">
                  Live analysis requires an OpenRouter API key.
                </p>
                {!hasError && onOpenConfig && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onOpenConfig}
                  >
                    Configure key
                  </Button>
                )}
              </div>
            )}
            {mode === "live" && toAnalyzeCount >= 10 && (
              <p className={warningClass}>
                <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                Large batch: {toAnalyzeCount} API requests
              </p>
            )}
            {(totalCount > 0 || isRunning) && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-1 flex items-center gap-2">
                  <label
                    htmlFor={concurrencyId}
                    className={cn(
                      "text-xs font-medium",
                      !isRunning && "cursor-pointer",
                    )}
                  >
                    Concurrency
                  </label>
                  <select
                    id={concurrencyId}
                    className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50"
                    value={concurrency}
                    disabled={isRunning}
                    onChange={(event) =>
                      onConcurrencyChange(Number(event.target.value))
                    }
                  >
                    {concurrencyOptions.map((option) => (
                      <option
                        key={option}
                        value={option}
                        className="cursor-pointer"
                      >
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                {isRunning ? (
                  <Button type="button" variant="outline" onClick={onCancel}>
                    Cancel
                  </Button>
                ) : (
                  <>
                    {pendingKeys.length > 0 && (
                      <Button
                        type="button"
                        disabled={
                          missingKey &&
                          pendingKeys.some((key) => !cachedKeys.has(key))
                        }
                        onClick={onRun}
                      >
                        <Play aria-hidden="true" data-icon="inline-start" />
                        {isCancelled || hasError
                          ? "Run remaining"
                          : "Run analysis"}
                      </Button>
                    )}
                    {failedCount > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          missingKey &&
                          queuedKeys.some(
                            (key) =>
                              queueItems[key]?.status === "error" &&
                              !cachedKeys.has(key),
                          )
                        }
                        onClick={onRetryFailed}
                      >
                        Retry failed
                      </Button>
                    )}
                    <Button type="button" variant="ghost" onClick={onClear}>
                      Clear queue
                    </Button>
                  </>
                )}
              </div>
            )}
            {isRunning && (
              <div className="space-y-1">
                <p className="flex justify-between font-medium tabular-nums">
                  <span>Progress</span>
                  <span>{progressCount}</span>
                </p>
                <Progress
                  aria-label="Analysis queue progress"
                  value={progress}
                />
              </div>
            )}
            {isCancelled && (
              <p
                role="status"
                className="text-xs text-muted-foreground tabular-nums"
              >
                Cancelled ({progressCount} completed)
              </p>
            )}

            {totalCount > 0 ? (
              <ul
                aria-label="Queued offers"
                className="divide-y rounded-lg border"
              >
                {queuedKeys.map((key) => {
                  const offer = offersByKey[key];
                  const title = offer?.title ?? key;
                  return (
                    <li
                      key={key}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
                    >
                      <div className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                        <CompanyAvatar
                          company={offer?.company ?? ""}
                          url={offer?.companyLogoUrl ?? null}
                        />
                        <div className="min-w-0 space-y-1">
                          <p className="font-medium wrap-anywhere">{title}</p>
                          {offer && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                              <span className="wrap-anywhere">
                                {offer.company}
                              </span>
                              <Badge variant="outline">
                                {sourceNames[offer.source]}
                              </Badge>
                            </div>
                          )}
                        </div>
                      </div>
                      <QueueItemStatus
                        item={queueItems[key]}
                        cached={cachedKeys.has(key)}
                      />
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!offer}
                          onClick={() => onInspectOffer(key)}
                        >
                          Details
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove ${title}`}
                          onClick={() => onRemoveItem(key)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              !isRunning && (
                <div
                  role="status"
                  className="flex items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-6 text-muted-foreground"
                >
                  {status === "completed" && !hasError ? (
                    <>
                      <CheckCircle2
                        aria-hidden="true"
                        className="size-5 text-emerald-600 dark:text-emerald-400"
                      />
                      All queued offers analyzed!
                    </>
                  ) : (
                    "Your queue is empty."
                  )}
                </div>
              )
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
