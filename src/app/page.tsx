"use client";

import { Database } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { Separator } from "@/components/ui/separator";
import { useApiKey } from "@/features/analysis/context/api-key-context";
import { useAnalysisRunner } from "@/features/analysis/hooks/use-analysis-runner";
import {
  activeAnalyses,
  getPendingQueuedKeys,
  selectActiveQueue,
  useAnalysisStore,
} from "@/features/analysis/store/analysis-store";
import { AnalyticsSummary } from "@/features/analytics/components/analytics-summary";
import { computeAnalyticsStats } from "@/features/analytics/stats";
import { OfferDetailDrawer } from "@/features/offers/components/offer-detail-drawer";
import { OffersFilters } from "@/features/offers/components/offers-filters";
import { OffersTable } from "@/features/offers/components/offers-table";
import { getOfferKey } from "@/features/offers/filtering";
import { useOfferQueryParams } from "@/features/offers/hooks/use-offer-query-params";
import { useOffers } from "@/features/offers/hooks/use-offers";

function Workspace() {
  const searchParams = useSearchParams();
  const { hasApiKey } = useApiKey();
  const state = useAnalysisStore();
  const {
    mode,
    decisionModelId,
    setLastOffersQuery,
    addToQueue,
    clearPending,
    toggleQueueKey,
    setConfigOpen,
  } = state;
  const { queuedKeys, queueItems } = selectActiveQueue(state);
  const {
    analyzeSingle,
    isAnalyzingOffer,
    offersByKey,
    isLoadingOffers,
    activeDecisionsByKey,
    runDecisionScreening,
    cancelDecisionScreening,
    decisionStatus,
    decisionTotal,
    decisionCompleted,
    decisionPassed,
    decisionFailed,
    decisionLastError,
    decisionLastErrorCode,
  } = useAnalysisRunner();
  const activeAnalysesByKey = activeAnalyses(state);
  const globalStats = useMemo(
    () =>
      computeAnalyticsStats(
        Object.values(offersByKey),
        activeAnalysesByKey,
        activeDecisionsByKey,
      ),
    [offersByKey, activeAnalysesByKey, activeDecisionsByKey],
  );
  const queuedKeySet = new Set(queuedKeys);
  const pendingQueuedCount = getPendingQueuedKeys(state).length;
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
    allFilteredKeys,
    availableOptions,
    stats,
    selectedOffer,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useOffers({
    mode,
    filters,
    sortBy,
    sortDir,
    page,
    pageSize,
    selectedOfferKey,
    analysesByKey: activeAnalysesByKey,
    decisionsByKey: activeDecisionsByKey,
    queuedKeys,
  });

  useEffect(() => {
    setLastOffersQuery(window.location.search);
  }, [searchParams, setLastOffersQuery]);

  const previousMode = useRef(mode);
  const lastPage = Math.max(1, Math.ceil(stats.totalFiltered / pageSize));
  useEffect(() => {
    if (previousMode.current !== mode) {
      previousMode.current = mode;
      setPage(1);
    } else if (
      filters.decisionFilter === "unscreened" &&
      !isFetching &&
      error === null &&
      page > lastPage
    ) {
      setPage(lastPage, "replace");
    }
  }, [
    mode,
    setPage,
    filters.decisionFilter,
    isFetching,
    error,
    page,
    lastPage,
  ]);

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
      toast.info("All unanalyzed filtered offers are already in analysis.");
    } else {
      addToQueue(newKeys);
      toast.success(
        `Added ${newKeys.length} unanalyzed ${newKeys.length === 1 ? "offer" : "offers"} to analysis${analyzedCount > 0 ? ` (${analyzedCount} already analyzed)` : ""}`,
      );
    }
  }

  return (
    <div className="flex flex-1 flex-col">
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
            {...globalStats}
            averageScore={
              globalStats.averageScore !== null
                ? Math.round(globalStats.averageScore)
                : null
            }
            isLoading={isLoadingOffers}
          />

          <section
            aria-label="Job offers"
            aria-busy={isFetching}
            className="overflow-hidden rounded-xl border bg-card text-card-foreground"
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
              pendingQueuedCount={pendingQueuedCount}
              onClearPending={() => {
                clearPending();
                toast.success("Cleared pending offers.");
              }}
              areFilteredActionsDisabled={isFetching || error !== null}
              mode={mode}
              hasApiKey={hasApiKey}
              decisionModelId={decisionModelId}
              onRunDecisionScreening={() =>
                void runDecisionScreening(allFilteredKeys)
              }
              onCancelDecisionScreening={cancelDecisionScreening}
              onOpenConfig={() => setConfigOpen(true)}
              decisionStatus={decisionStatus}
              decisionTotal={decisionTotal}
              decisionCompleted={decisionCompleted}
              decisionPassed={decisionPassed}
              decisionFailed={decisionFailed}
              decisionLastError={decisionLastError}
              decisionLastErrorCode={decisionLastErrorCode}
            />
            <OffersTable
              offers={items}
              analysesByKey={activeAnalysesByKey}
              decisionsByKey={activeDecisionsByKey}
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
            isAnalyzing={
              selectedOffer
                ? isAnalyzingOffer(getOfferKey(selectedOffer))
                : false
            }
            analysis={
              selectedOfferKey
                ? (activeAnalysesByKey[selectedOfferKey] ?? null)
                : null
            }
            decision={
              selectedOfferKey
                ? (activeDecisionsByKey[selectedOfferKey] ?? null)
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
