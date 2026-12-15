"use client";

import {
  AlertCircle,
  ArrowLeft,
  Info,
  KeyRound,
  LoaderCircle,
  Play,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { parseAsInteger, useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { TablePagination } from "@/components/shared/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { CompanyAvatar } from "@/features/offers/components/company-avatar";
import { OfferDetailDrawer } from "@/features/offers/components/offer-detail-drawer";
import {
  getOfferKey,
  sourceNames,
  workModeLabels,
} from "@/features/offers/components/offer-display";
import {
  OfferHeading,
  OfferSalary,
  OfferWorkMode,
} from "@/features/offers/components/offer-summary";
import { formatOfferSalary } from "@/features/offers/salary";
import type { OfferKey } from "@/features/offers/types";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { DEFAULT_USER_PROMPT, MAX_ANALYSIS_CONCURRENCY } from "../constants";
import { useApiKey } from "../context/api-key-context";
import { useAnalysisRunner } from "../hooks/use-analysis-runner";
import { isKeyConfigurationError } from "../request-error";
import {
  activeAnalyses,
  selectActiveQueue,
  useAnalysisStore,
} from "../store/analysis-store";
import type { AnalysisQueueItem, OfferAnalysis } from "../types";
import { AnalysisRunDetails } from "./analysis-run-details";
import { MatchScoreBadge } from "./match-score-badge";

const warningClass =
  "flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200";

function AnalysisControls() {
  const [clearDialog, setClearDialog] = useState<{
    action: "completed" | "all";
    open: boolean;
  }>({ action: "completed", open: false });
  const {
    mode,
    modelId,
    decisionModelId,
    userPrompt,
    concurrency,
    setConcurrency,
    setConfigOpen,
    clearCompleted,
    clearQueue,
  } = useAnalysisStore();
  const { queuedKeys, queueItems } = useAnalysisStore(selectActiveQueue);
  const { hasApiKey } = useApiKey();
  const {
    status,
    toAnalyzeCount,
    cachedKeys,
    completedCount,
    failedCount,
    lastError,
    lastErrorCode,
    batchTotal,
    batchSucceeded,
    isCheckingCache,
    isLoadingOffers,
    run,
    cancel,
    retryFailed,
  } = useAnalysisRunner();

  const running = status === "running";
  const hasError = failedCount > 0 || Boolean(lastError);
  const needsKey = mode === "live" && !hasApiKey && toAnalyzeCount > 0;
  const hasKeyError = mode === "live" && isKeyConfigurationError(lastErrorCode);
  const cannotRun = needsKey || isLoadingOffers || isCheckingCache;
  // The runner includes newly finished analyses in cachedKeys. Count each offer once.
  const cached = queuedKeys.filter(
    (key) => cachedKeys.has(key) && queueItems[key]?.status !== "success",
  ).length;
  const counts = {
    Total: queuedKeys.length,
    Pending: Math.max(0, toAnalyzeCount - failedCount),
    Cached: cached,
    Done: completedCount - cached,
    Failed: failedCount,
  };
  const progressTotal = running && batchTotal > 0 ? batchTotal : counts.Total;
  const progressSucceeded =
    running && batchTotal > 0 ? batchSucceeded : completedCount;
  const clearingAll = clearDialog.action === "all";
  const clearLabel = clearingAll ? "Clear all" : "Clear completed";
  const clearCount = clearingAll ? counts.Total : completedCount;
  const offerLabel = clearCount === 1 ? "offer" : "offers";
  const configureKey = (
    <Button variant="outline" size="sm" onClick={() => setConfigOpen(true)}>
      Configure key
    </Button>
  );

  return (
    <Card className="rounded-lg border px-4 ring-0 sm:px-5">
      <section
        aria-labelledby="active-ai-configuration"
        className="min-w-0 space-y-2 border-b pb-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="active-ai-configuration" className="text-sm font-semibold">
            Active AI Configuration
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfigOpen(true)}
          >
            Edit
          </Button>
        </div>
        <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-muted-foreground">Analysis model</dt>
            <dd className="font-mono wrap-anywhere">{modelId}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">Decision model</dt>
            <dd className="font-mono wrap-anywhere">{decisionModelId}</dd>
          </div>
          <div className="min-w-0 space-y-1 sm:col-span-2">
            <dt className="text-muted-foreground">Analysis prompt</dt>
            <dd
              tabIndex={0}
              className="max-h-24 overflow-y-auto rounded-md border bg-muted/30 px-3 py-2 text-xs wrap-anywhere whitespace-pre-wrap text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {userPrompt || DEFAULT_USER_PROMPT}
            </dd>
          </div>
        </dl>
      </section>
      <dl className="grid grid-cols-3 gap-y-3 sm:grid-cols-5 sm:divide-x">
        {Object.entries(counts).map(([label, count]) => (
          <div key={label} className="space-y-1 sm:px-5 sm:first:pl-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
              className={cn(
                "text-2xl font-semibold tracking-tight tabular-nums",
                label === "Failed" && count > 0 && "text-destructive",
              )}
            >
              {count}
            </dd>
          </div>
        ))}
      </dl>

      {hasError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive"
        >
          <AlertCircle aria-hidden="true" className="size-4" />
          <div className="min-w-36 flex-1 wrap-anywhere">
            <p className="font-semibold">
              {failedCount > 0
                ? `${failedCount} ${failedCount === 1 ? "analysis" : "analyses"} failed`
                : "Analysis stopped"}
            </p>
            {lastError && <p>{lastError}</p>}
          </div>
          {hasKeyError && configureKey}
        </div>
      )}
      {needsKey && (
        <div className={warningClass}>
          <TriangleAlert aria-hidden="true" className="size-4" />
          <p className="min-w-36 flex-1">
            Live analysis requires an OpenRouter API key.
          </p>
          {!hasKeyError && configureKey}
        </div>
      )}
      {mode === "live" && toAnalyzeCount >= 10 && (
        <div className={warningClass}>
          <TriangleAlert aria-hidden="true" className="size-4" />
          <p>
            This large batch will send {toAnalyzeCount} API requests. OpenRouter
            charges may apply.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <label
          className={cn(
            "mr-2 flex items-center gap-2 text-sm font-medium",
            !running && "cursor-pointer",
          )}
        >
          Concurrency
          <select
            className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50"
            value={concurrency}
            disabled={running}
            onChange={(event) => setConcurrency(Number(event.target.value))}
          >
            {Array.from({ length: MAX_ANALYSIS_CONCURRENCY }, (_, index) => (
              <option className="cursor-pointer" key={index} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
        </label>
        {running ? (
          <Button variant="outline" onClick={cancel}>
            Cancel
          </Button>
        ) : (
          <Button
            disabled={cannotRun || toAnalyzeCount === 0}
            onClick={() => void run()}
          >
            <Play aria-hidden="true" />
            {status === "cancelled" ? "Run remaining" : "Run analysis"}
          </Button>
        )}
        {failedCount > 0 && (
          <Button
            variant="outline"
            disabled={running || cannotRun}
            onClick={() => void retryFailed()}
          >
            Retry failed
          </Button>
        )}
        {isCheckingCache && (
          <span role="status" className="text-xs text-muted-foreground">
            Checking cache…
          </span>
        )}
        <div className="flex flex-wrap gap-1 sm:ml-auto">
          {completedCount > 0 && (
            <Button
              variant="outline"
              disabled={running}
              aria-haspopup="dialog"
              onClick={() =>
                setClearDialog({ action: "completed", open: true })
              }
            >
              Clear completed
            </Button>
          )}
          <Button
            variant="outline"
            className="hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/10"
            disabled={running || !queuedKeys.length}
            aria-haspopup="dialog"
            onClick={() => setClearDialog({ action: "all", open: true })}
          >
            Clear all
          </Button>
        </div>
      </div>
      {counts.Total > 0 && (
        <div className="space-y-2">
          <p className="flex justify-between text-xs font-medium tabular-nums">
            <span>Progress</span>
            <span>
              {progressSucceeded} / {progressTotal} succeeded
            </span>
          </p>
          <Progress
            aria-label="Analysis progress"
            value={(progressSucceeded / progressTotal) * 100}
          />
        </div>
      )}
      <ConfirmDialog
        open={clearDialog.open}
        onOpenChange={(open) => setClearDialog({ ...clearDialog, open })}
        title={`${clearLabel} offers?`}
        description={
          clearingAll
            ? `Remove ${clearCount === 1 ? "1 offer" : `all ${clearCount} offers`} from the analysis workspace list?`
            : `Remove ${clearCount} completed ${offerLabel} from the analysis workspace list? Cached scores will remain saved.`
        }
        confirmLabel={clearLabel}
        destructive={clearingAll}
        onConfirm={clearingAll ? clearQueue : clearCompleted}
      />
    </Card>
  );
}

function OfferStatus({
  item,
  analysis,
  running,
}: {
  item: AnalysisQueueItem | undefined;
  analysis: OfferAnalysis | undefined;
  running: boolean;
}) {
  if (analysis) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        <MatchScoreBadge score={analysis.result.matchScore} />
        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
              />
            }
            aria-label="Show run details"
            onClick={(event) => event.stopPropagation()}
          >
            <Info aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent className="w-72 max-w-[calc(100vw-2rem)]">
            <PopoverTitle>Run details</PopoverTitle>
            <AnalysisRunDetails analysis={analysis} />
          </PopoverContent>
        </Popover>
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
  if (item?.status === "cancelled")
    return <Badge variant="outline">Cancelled</Badge>;
  return (
    <Badge variant="secondary">
      {running && item?.status === "queued" ? "Queued" : "Pending"}
    </Badge>
  );
}

function QueueActions({
  title,
  onOpen,
  onRemove,
}: {
  title: string;
  onOpen?: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 justify-end gap-1">
      <Button
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        disabled={!onOpen}
        onClick={onOpen}
      >
        Details
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${title}`}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

export function AnalysisWorkspace() {
  const [selectedOfferKey, setSelectedOfferKey] = useState<OfferKey | null>(
    null,
  );
  const [requestedPage, setRequestedPage] = useQueryState(
    "page",
    parseAsInteger.withDefault(1),
  );
  const state = useAnalysisStore();
  const {
    mode,
    lastOffersQuery,
    setConfigOpen,
    toggleQueueKey,
    removeFromQueue,
  } = state;
  const { queuedKeys, queueItems } = selectActiveQueue(state);
  const activeAnalysesByKey = activeAnalyses(state);
  const {
    offersByKey,
    isLoadingOffers,
    analyzeSingle,
    isAnalyzingOffer,
    status,
  } = useAnalysisRunner();
  const selectedOffer = selectedOfferKey
    ? (offersByKey[selectedOfferKey] ?? null)
    : null;
  const offersHref = lastOffersQuery ? `/${lastOffersQuery}` : "/";
  const pageCount = Math.max(
    1,
    Math.ceil(queuedKeys.length / DEFAULT_PAGE_SIZE),
  );
  const page = Math.min(Math.max(1, requestedPage), pageCount);
  const pageStart = (page - 1) * DEFAULT_PAGE_SIZE;
  const pageKeys = queuedKeys.slice(pageStart, pageStart + DEFAULT_PAGE_SIZE);

  useEffect(() => {
    if (!isLoadingOffers && requestedPage !== page) {
      void setRequestedPage(page);
    }
  }, [isLoadingOffers, page, requestedPage, setRequestedPage]);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-[1.125rem] py-7 sm:px-4 md:px-6 lg:px-10">
      <Link
        href={offersHref}
        className="inline-flex cursor-pointer items-center gap-2 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to offers
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2.5">
          <p className="flex items-center gap-2 font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-primary"
            />
            AI EVALUATION
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Analysis workspace
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="secondary">{mode === "demo" ? "Demo" : "Live"}</Badge>
          <Button variant="outline" onClick={() => setConfigOpen(true)}>
            <KeyRound aria-hidden="true" /> Configure AI &amp; Key
          </Button>
        </div>
      </div>

      <AnalysisControls />
      {isLoadingOffers ? (
        <OffersTableSkeleton />
      ) : queuedKeys.length === 0 ? (
        <EmptyState
          title="No offers added for analysis"
          description="Add offers from the dashboard to compare their match scores here."
          action={
            <Link className={buttonVariants()} href={offersHref}>
              Browse offers
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl text-card-foreground md:border md:bg-card">
          <table
            aria-label="Queued offers"
            className="hidden w-full table-fixed text-left text-sm md:table"
          >
            <thead className="border-b bg-muted/40 text-xs font-medium tracking-wider text-muted-foreground uppercase">
              <tr className="[&>th]:h-9 [&>th]:pr-2 [&>th]:font-medium [&>th:first-child]:pl-4 lg:[&>th:first-child]:pl-5 [&>th:last-child]:pr-4 lg:[&>th:last-child]:pr-5">
                <th scope="col">Offer</th>
                <th scope="col" className="w-[26%]">
                  Work mode &amp; salary
                </th>
                <th scope="col" className="w-[21%]">
                  Status
                </th>
                <th scope="col" className="w-36 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {pageKeys.map((key) => {
                const offer = offersByKey[key];
                const title = offer?.title ?? key;
                return (
                  <tr
                    key={key}
                    className="border-b last:border-b-0 [&>td]:h-[4.25rem] [&>td]:py-3 [&>td]:pr-2 [&>td]:align-middle [&>td:first-child]:pl-4 lg:[&>td:first-child]:pl-5 [&>td:last-child]:pr-4 lg:[&>td:last-child]:pr-5"
                  >
                    <td>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CompanyAvatar
                          company={offer?.company ?? ""}
                          url={offer?.companyLogoUrl ?? null}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm leading-snug font-semibold wrap-break-word">
                            {title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                            {offer ? (
                              <>
                                <span className="wrap-break-word">
                                  {offer.company}
                                </span>
                                <span className="rounded-sm border px-1.5 py-0.5 font-mono text-[0.625rem] leading-none whitespace-nowrap">
                                  {sourceNames[offer.source]}
                                </span>
                              </>
                            ) : (
                              "Offer unavailable"
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="space-y-0.5 text-xs wrap-anywhere">
                      {offer && (
                        <>
                          <p className="font-medium">
                            {workModeLabels[offer.workMode]}
                          </p>
                          <p className="text-muted-foreground">
                            {formatOfferSalary(offer)}
                          </p>
                        </>
                      )}
                    </td>
                    <td>
                      <OfferStatus
                        item={queueItems[key]}
                        analysis={activeAnalysesByKey[key]}
                        running={status === "running"}
                      />
                    </td>
                    <td>
                      <QueueActions
                        title={title}
                        onOpen={offer && (() => setSelectedOfferKey(key))}
                        onRemove={() => removeFromQueue(key)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul aria-label="Queued offers" className="space-y-3 p-4 md:hidden">
            {pageKeys.map((key) => {
              const offer = offersByKey[key];
              const onOpen = offer && (() => setSelectedOfferKey(key));

              return (
                <li
                  key={key}
                  className="space-y-3 rounded-xl border bg-card/50 p-4"
                >
                  {offer ? (
                    <OfferHeading offer={offer} onOpen={onOpen} showChevron />
                  ) : (
                    <div className="flex items-start gap-2.5">
                      <CompanyAvatar company="" url={null} />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm leading-snug font-semibold wrap-break-word">
                          {key}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Offer unavailable
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <OfferStatus
                        item={queueItems[key]}
                        analysis={activeAnalysesByKey[key]}
                        running={status === "running"}
                      />
                    </div>
                    <QueueActions
                      title={offer?.title ?? key}
                      onOpen={onOpen}
                      onRemove={() => removeFromQueue(key)}
                    />
                  </div>
                  {offer && (
                    <div className="grid grid-cols-2 gap-3">
                      <OfferWorkMode offer={offer} />
                      <OfferSalary offer={offer} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <TablePagination
            page={page}
            pageSize={DEFAULT_PAGE_SIZE}
            totalCount={queuedKeys.length}
            onPageChange={(nextPage) => {
              if (nextPage !== page) {
                void setRequestedPage(nextPage, { history: "push" });
              }
            }}
            itemLabel="queued offers"
          />
        </div>
      )}
      <OfferDetailDrawer
        offer={selectedOffer}
        isAnalyzing={
          selectedOffer ? isAnalyzingOffer(getOfferKey(selectedOffer)) : false
        }
        analysis={
          selectedOfferKey
            ? (activeAnalysesByKey[selectedOfferKey] ?? null)
            : null
        }
        isQueued={
          selectedOfferKey !== null && queuedKeys.includes(selectedOfferKey)
        }
        open={selectedOffer !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedOfferKey(null);
        }}
        onAnalyzeOffer={(offer) => void analyzeSingle(getOfferKey(offer))}
        onToggleQueue={toggleQueueKey}
      />
    </main>
  );
}
