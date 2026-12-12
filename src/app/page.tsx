"use client";

import { Database } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/layout/app-header";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { Separator } from "@/components/ui/separator";
import { AnalysisQueuePanel } from "@/features/analysis/components/analysis-queue-panel";
import { ByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import { useApiKey } from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import { useAnalysisStore } from "@/features/analysis/store/analysis-store";
import { AnalyticsSummary } from "@/features/analytics/components/analytics-summary";
import { OfferDetailDrawer } from "@/features/offers/components/offer-detail-drawer";
import { OffersFilters } from "@/features/offers/components/offers-filters";
import { OffersTable } from "@/features/offers/components/offers-table";
import { getOfferKey } from "@/features/offers/filtering";
import { useOfferQueryParams } from "@/features/offers/hooks/use-offer-query-params";
import { useOffers } from "@/features/offers/hooks/use-offers";
import type { OfferKey } from "@/features/offers/types";

function Workspace() {
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const returnToQueue = useRef(false);
  const returnToOfferKey = useRef<OfferKey | null>(null);
  const { apiKey, hasApiKey, setApiKey, clearApiKey } = useApiKey();
  const {
    mode,
    modelId,
    userPrompt,
    queuedKeys,
    queueItems,
    demoAnalysesByKey,
    liveAnalysesByKey,
    concurrency,
    isQueueOpen,
    setMode,
    setModelId,
    setUserPrompt,
    addToQueue,
    removeFromQueue,
    toggleQueueKey,
    clearQueue,
    setConcurrency,
    setQueueOpen,
  } = useAnalysisStore();
  const activeAnalysesByKey =
    mode === "demo" ? demoAnalysesByKey : liveAnalysesByKey;
  const queuedKeySet = new Set(queuedKeys);
  const {
    filters,
    sortBy,
    sortDir,
    page,
    pageSize,
    selectedOfferKey,
    setFilters,
    setSort,
    setPage,
    setSelectedOfferKey,
    resetFilters,
  } = useOfferQueryParams();
  const {
    items,
    offersByKey,
    allFilteredKeys,
    availableOptions,
    stats,
    selectedOffer,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useOffers({
    filters,
    sortBy,
    sortDir,
    page,
    pageSize,
    selectedOfferKey,
    analysesByKey: activeAnalysesByKey,
    queuedKeys,
  });
  const activeOfferKeys = Object.keys(offersByKey) as OfferKey[];
  const {
    run,
    cancel,
    retryFailed,
    analyzeSingle,
    cachedKeys,
    cachedCount,
    toAnalyzeCount,
    batchSucceeded,
    batchTotal,
    failedCount,
    lastError,
    status,
  } = useAnalysisRunner(activeOfferKeys);

  useEffect(() => {
    if (selectedOfferKey === null) {
      if (returnToQueue.current) {
        returnToQueue.current = false;
        setQueueOpen(true);
      }
    } else if (useAnalysisStore.getState().isQueueOpen) {
      // Browser history can restore an offer while the queue is open.
      returnToOfferKey.current = null;
      setQueueOpen(false);
    }
  }, [selectedOfferKey, setQueueOpen]);

  function inspectQueuedOffer(key: OfferKey) {
    returnToQueue.current = true;
    returnToOfferKey.current = null;
    setQueueOpen(false);
    setSelectedOfferKey(key);
  }

  function openQueueFromOffer() {
    returnToOfferKey.current = selectedOfferKey;
    returnToQueue.current = false;
    setSelectedOfferKey(null);
    setQueueOpen(true);
  }

  function changeQueueOpen(open: boolean) {
    setQueueOpen(open);
    if (!open && returnToOfferKey.current !== null) {
      const key = returnToOfferKey.current;
      returnToOfferKey.current = null;
      setSelectedOfferKey(key);
    }
  }

  function queueFilteredOffers() {
    const unanalyzedKeys = allFilteredKeys.filter(
      (key) => !activeAnalysesByKey[key],
    );
    const analyzedCount = allFilteredKeys.length - unanalyzedKeys.length;
    const newKeys = unanalyzedKeys.filter((key) => !queuedKeySet.has(key));
    if (allFilteredKeys.length === 0) {
      toast.info("No filtered offers to add.");
    } else if (unanalyzedKeys.length === 0) {
      toast.info("All filtered offers are already analyzed");
    } else if (newKeys.length === 0) {
      toast.info("All unanalyzed filtered offers are already queued.");
    } else {
      addToQueue(newKeys);
      toast.success(
        `Added ${newKeys.length} unanalyzed ${newKeys.length === 1 ? "offer" : "offers"} to queue${analyzedCount > 0 ? ` (${analyzedCount} already analyzed)` : ""}`,
      );
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setPage(1);
        }}
        hasApiKey={hasApiKey}
        onConfigureAi={() => setConfigurationOpen(true)}
      />
      <ByokKeyDialog
        open={configurationOpen}
        onOpenChange={setConfigurationOpen}
        mode={mode}
        apiKey={apiKey}
        modelId={modelId}
        userPrompt={userPrompt}
        onSave={(next) => {
          setApiKey(next.apiKey);
          setModelId(next.modelId);
          setUserPrompt(next.userPrompt);
          toast.success("AI configuration saved.");
        }}
        onClearKey={() => {
          clearApiKey();
          toast.success("OpenRouter API key cleared.");
        }}
      />

      <div className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col px-[1.125rem] sm:px-4 md:px-6 lg:px-10">
        <main className="flex-1 space-y-6 pt-7 pb-8">
          <div className="space-y-2.5">
            <p className="flex items-center gap-2 font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-primary"
              />
              Matching workspace
            </p>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
              Job dashboard
            </h1>
            <p className="text-sm text-muted-foreground">
              Filter opportunities, analyze fit, and find your next role.
            </p>
          </div>

          <AnalyticsSummary
            {...stats}
            averageScore={
              stats.averageScore !== null
                ? Math.round(stats.averageScore)
                : null
            }
            isLoading={isLoading}
          />

          <section
            aria-label="Job offers"
            aria-busy={isFetching}
            className="rounded-lg border bg-card text-card-foreground"
          >
            <OffersFilters
              filters={filters}
              sortBy={sortBy}
              sortDir={sortDir}
              totalFiltered={stats.totalFiltered}
              availableLocations={availableOptions.locations}
              availableSkills={availableOptions.skills}
              onFiltersChange={setFilters}
              onSortChange={setSort}
              onResetFilters={resetFilters}
              onAddFilteredToQueue={queueFilteredOffers}
              isAddFilteredDisabled={isFetching || error !== null}
            />
            <OffersTable
              offers={items}
              analysesByKey={activeAnalysesByKey}
              queuedKeys={queuedKeySet}
              queueItems={queueItems}
              page={page}
              pageSize={pageSize}
              totalCount={stats.totalFiltered}
              sortBy={sortBy}
              sortDir={sortDir}
              isLoading={isLoading}
              error={error}
              onRetry={refetch}
              onToggleQueue={toggleQueueKey}
              onToggleAllVisible={(keys, checked) => {
                if (checked) addToQueue(keys);
                else keys.forEach(removeFromQueue);
              }}
              onPageChange={setPage}
              onSelectOffer={(offer) => setSelectedOfferKey(getOfferKey(offer))}
              onSortChange={(field) =>
                setSort(
                  field,
                  field === sortBy && sortDir === "desc" ? "asc" : "desc",
                )
              }
              onResetFilters={resetFilters}
            />
          </section>
          <OfferDetailDrawer
            offer={selectedOffer}
            analysis={
              selectedOfferKey
                ? (activeAnalysesByKey[selectedOfferKey] ?? null)
                : null
            }
            isQueued={
              selectedOfferKey !== null && queuedKeySet.has(selectedOfferKey)
            }
            open={selectedOffer !== null}
            onOpenChange={(open) => {
              if (!open) setSelectedOfferKey(null);
            }}
            onToggleQueue={toggleQueueKey}
            onAnalyzeOffer={(offer) => void analyzeSingle(getOfferKey(offer))}
            queuedCount={queuedKeys.length}
            onOpenQueue={openQueueFromOffer}
          />
        </main>

        <footer className="pb-20">
          <Separator />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Database aria-hidden="true" className="size-3.5" />
              Sample dataset
            </span>
            <span className="inline-flex items-center gap-2" role="status">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-primary"
              />
              {mode === "demo" ? "Demo environment" : "Live (BYOK) environment"}
            </span>
          </div>
        </footer>
      </div>
      <AnalysisQueuePanel
        mode={mode}
        hasApiKey={hasApiKey}
        queuedKeys={queuedKeys}
        queueItems={queueItems}
        offersByKey={offersByKey}
        cachedKeys={cachedKeys}
        cachedCount={cachedCount}
        toAnalyzeCount={toAnalyzeCount}
        batchSucceeded={batchSucceeded}
        batchTotal={batchTotal}
        failedCount={failedCount}
        errorMessage={lastError}
        status={status}
        concurrency={concurrency}
        open={isQueueOpen && selectedOfferKey === null && !configurationOpen}
        onOpenChange={changeQueueOpen}
        onConcurrencyChange={setConcurrency}
        onRun={() => void run()}
        onCancel={cancel}
        onRetryFailed={() => void retryFailed()}
        onClear={clearQueue}
        onInspectOffer={inspectQueuedOffer}
        onRemoveItem={removeFromQueue}
        onOpenConfig={() => setConfigurationOpen(true)}
      />
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[100rem] px-5 py-7">
          <OffersTableSkeleton />
        </div>
      }
    >
      <Workspace />
    </Suspense>
  );
}
