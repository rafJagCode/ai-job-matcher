"use client";

import { Database } from "lucide-react";
import { useQueryState } from "nuqs";
import {
  type ComponentProps,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/layout/app-header";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { Separator } from "@/components/ui/separator";
import {
  AnalysisQueuePanel,
  type AnalysisQueuePanelProps,
} from "@/features/analysis/components/analysis-queue-panel";
import { ByokKeyDialog } from "@/features/analysis/components/byok-key-dialog";
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  DEFAULT_USER_PROMPT,
} from "@/features/analysis/constants";
import type {
  AiMode,
  OfferAnalysis,
  OpenRouterModelId,
} from "@/features/analysis/types";
import { AnalyticsSummary } from "@/features/analytics/components/analytics-summary";
import { OfferDetailDrawer } from "@/features/offers/components/offer-detail-drawer";
import { getOfferKey } from "@/features/offers/components/offer-display";
import { OffersFilters } from "@/features/offers/components/offers-filters";
import { OffersTable } from "@/features/offers/components/offers-table";
import { OfferFiltersSchema } from "@/features/offers/schemas";
import type {
  OfferKey,
  OfferSortField,
  SortDirection,
  UnifiedOffer,
} from "@/features/offers/types";
import {
  DEMO_ANALYSES,
  INITIAL_DEMO_ANALYZED_KEYS,
} from "@/mocks/demo-analyses";
import { MOCK_OFFERS } from "@/mocks/offers";

const initialDemoAnalyses = Object.fromEntries<OfferAnalysis>(
  INITIAL_DEMO_ANALYZED_KEYS.flatMap((key) => {
    const analysis = DEMO_ANALYSES[key];
    return analysis ? [[key, analysis]] : [];
  }),
);
const initialDemoScores = Object.values(initialDemoAnalyses).map(
  ({ result }) => result.matchScore,
);
const noAnalyses: Record<string, OfferAnalysis> = {};
const noOffers: UnifiedOffer[] = [];
const pageSize = 6;

function demoSortValue(offer: UnifiedOffer, field: OfferSortField) {
  switch (field) {
    case "matchScore":
      return initialDemoAnalyses[getOfferKey(offer)]?.result.matchScore ?? null;
    case "salary":
      return offer.salaryMonthlyMax ?? offer.salaryMonthlyMin;
    default:
      return offer[field];
  }
}

const scoreBuckets = [
  { label: "0-24", min: 0, max: 24 },
  { label: "25-49", min: 25, max: 49 },
  { label: "50-74", min: 50, max: 74 },
  { label: "75-100", min: 75, max: 100 },
];

const availableLocations = [
  ...new Set(MOCK_OFFERS.flatMap((offer) => offer.locations)),
].sort((first, second) => first.localeCompare(second, "en"));
const availableSkills = [
  ...new Set(
    MOCK_OFFERS.flatMap((offer) => offer.skills.map((skill) => skill.name)),
  ),
].sort((first, second) => first.localeCompare(second, "en"));

function OfferResults({
  mode,
  ...tableProps
}: Omit<ComponentProps<typeof OffersTable>, "onSelectOffer"> & {
  mode: AiMode;
}) {
  const [selectedOfferKey, setSelectedOfferKey] = useQueryState("offer");
  const selectedOffer =
    mode === "demo" && selectedOfferKey
      ? (MOCK_OFFERS.find((offer) => getOfferKey(offer) === selectedOfferKey) ??
        null)
      : null;

  return (
    <>
      <OffersTable
        {...tableProps}
        onSelectOffer={(offer) => void setSelectedOfferKey(getOfferKey(offer))}
      />
      <OfferDetailDrawer
        offer={selectedOffer}
        analysis={
          selectedOfferKey
            ? (tableProps.analysesByKey[selectedOfferKey] ?? null)
            : null
        }
        isQueued={
          selectedOfferKey !== null &&
          tableProps.queuedKeys.has(selectedOfferKey)
        }
        open={selectedOffer !== null}
        onOpenChange={(open) => {
          if (!open) void setSelectedOfferKey(null);
        }}
        onToggleQueue={tableProps.onToggleQueue}
        onAnalyzeOffer={() =>
          toast.info("Offer analysis will be available in a later update.")
        }
      />
    </>
  );
}

export default function Home() {
  const [mode, setMode] = useState<AiMode>("demo");
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [modelId, setModelId] = useState<OpenRouterModelId>(
    DEFAULT_OPENROUTER_MODEL_ID,
  );
  const [userPrompt, setUserPrompt] = useState(DEFAULT_USER_PROMPT);
  const [filters, setFilters] = useState(() => OfferFiltersSchema.parse({}));
  const [page, setPage] = useState(1);
  const [queuedKeys, setQueuedKeys] = useState(() => new Set<OfferKey>());
  const [concurrency, setConcurrency] = useState(2);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [queueStatus, setQueueStatus] =
    useState<AnalysisQueuePanelProps["status"]>("idle");
  const [completedCount, setCompletedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const queueTimer = useRef<number | null>(null);
  const [{ sortBy, sortDir }, setSort] = useState<{
    sortBy: OfferSortField;
    sortDir: SortDirection;
  }>({ sortBy: "publishedAt", sortDir: "desc" });

  useEffect(() => {
    return () => {
      if (queueTimer.current !== null) {
        window.clearInterval(queueTimer.current);
        queueTimer.current = null;
      }
    };
  }, []);

  const filteredOffers = mode === "demo" ? MOCK_OFFERS : noOffers;
  const pageOffers = useMemo(() => {
    const sorted = [...filteredOffers].sort((first, second) => {
      const a = demoSortValue(first, sortBy);
      const b = demoSortValue(second, sortBy);
      if (a === null) return b === null ? 0 : 1;
      if (b === null) return -1;

      const comparison =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a).localeCompare(String(b), "en");
      return sortDir === "asc" ? comparison : -comparison;
    });

    return sorted.slice((page - 1) * pageSize, page * pageSize);
  }, [filteredOffers, page, sortBy, sortDir]);
  const totalFiltered = filteredOffers.length;
  const cachedCount =
    mode === "demo"
      ? [...queuedKeys].filter((key) => key in initialDemoAnalyses).length
      : 0;
  const toAnalyzeCount = queuedKeys.size - cachedCount;
  const scores = mode === "demo" ? initialDemoScores : [];
  const analyzedCount = scores.length;
  const averageScore = analyzedCount
    ? scores.reduce((sum, score) => sum + score, 0) / analyzedCount
    : null;
  const distribution = scoreBuckets.map(({ label, min, max }) => ({
    label,
    count: scores.filter((score) => score >= min && score <= max).length,
  }));

  function resetFilters() {
    setFilters(OfferFiltersSchema.parse({}));
    setPage(1);
  }

  function changeSort(sortBy: OfferSortField, sortDir: SortDirection) {
    setSort({ sortBy, sortDir });
    setPage(1);
  }

  function stopQueuePreview() {
    if (queueTimer.current !== null) {
      window.clearInterval(queueTimer.current);
      queueTimer.current = null;
    }
  }

  function resetQueuePreview() {
    stopQueuePreview();
    setQueueStatus("idle");
    setCompletedCount(0);
    setFailedCount(0);
  }

  function setOffersQueued(keys: OfferKey[], checked: boolean) {
    const next = new Set(queuedKeys);
    for (const key of keys) {
      if (checked) next.add(key);
      else next.delete(key);
    }
    if (next.size === queuedKeys.size) return;

    resetQueuePreview();
    if (queuedKeys.size === 0) setIsCollapsed(false);
    setQueuedKeys(next);
  }

  function runQueuePreview(retryFailed = false) {
    if (queueTimer.current !== null || queuedKeys.size === 0) return;
    if (mode === "live" && !apiKey && toAnalyzeCount > 0) {
      setConfigurationOpen(true);
      return;
    }

    const startingCount = retryFailed
      ? completedCount - failedCount
      : cachedCount;
    const batchSize = retryFailed ? failedCount : toAnalyzeCount;
    setCompletedCount(startingCount);
    setFailedCount(0);

    if (batchSize === 0) {
      setQueueStatus("completed");
      return;
    }

    setQueueStatus("running");
    let processed = 0;
    queueTimer.current = window.setInterval(() => {
      processed = Math.min(processed + concurrency, batchSize);
      setCompletedCount(startingCount + processed);
      if (processed < batchSize) return;

      stopQueuePreview();
      // Simulate one failure in larger batches so Retry failed can be previewed.
      setFailedCount(!retryFailed && batchSize >= 5 ? 1 : 0);
      setQueueStatus("completed");
    }, 850);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        mode={mode}
        onModeChange={(nextMode) => {
          resetQueuePreview();
          setMode(nextMode);
          setPage(1);
        }}
        hasApiKey={Boolean(apiKey)}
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
          setApiKey("");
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
            totalFiltered={totalFiltered}
            analyzedCount={analyzedCount}
            averageScore={averageScore}
            strongMatches={scores.filter((score) => score >= 75).length}
            distribution={distribution}
          />

          <section
            aria-label="Job offers"
            className="rounded-lg border bg-card text-card-foreground"
          >
            <OffersFilters
              filters={filters}
              sortBy={sortBy}
              sortDir={sortDir}
              totalFiltered={totalFiltered}
              availableLocations={availableLocations}
              availableSkills={availableSkills}
              onFiltersChange={setFilters}
              onSortChange={changeSort}
              onResetFilters={resetFilters}
              onAddFilteredToQueue={() =>
                setOffersQueued(filteredOffers.map(getOfferKey), true)
              }
            />
            <Suspense
              fallback={
                <div className="p-3 sm:p-5">
                  <OffersTableSkeleton />
                </div>
              }
            >
              <OfferResults
                mode={mode}
                offers={pageOffers}
                analysesByKey={
                  mode === "demo" ? initialDemoAnalyses : noAnalyses
                }
                queuedKeys={queuedKeys}
                page={page}
                pageSize={pageSize}
                totalCount={totalFiltered}
                sortBy={sortBy}
                sortDir={sortDir}
                onToggleQueue={(key) =>
                  setOffersQueued([key], !queuedKeys.has(key))
                }
                onToggleAllVisible={setOffersQueued}
                onPageChange={setPage}
                onSortChange={(field) =>
                  changeSort(
                    field,
                    field === sortBy && sortDir === "desc" ? "asc" : "desc",
                  )
                }
                onResetFilters={mode === "demo" ? resetFilters : undefined}
              />
            </Suspense>
          </section>
        </main>

        <footer className={queuedKeys.size > 0 ? "pb-44 sm:pb-36" : "pb-5"}>
          <Separator />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Database aria-hidden="true" className="size-3.5" />
              {mode === "demo" ? "Sample dataset" : "Real offers"}
            </span>
            <span className="inline-flex items-center gap-2" role="status">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-primary"
              />
              {mode === "demo" ? "Demo environment" : "Live environment"}
            </span>
          </div>
        </footer>
      </div>
      <AnalysisQueuePanel
        mode={mode}
        hasApiKey={Boolean(apiKey)}
        totalCount={queuedKeys.size}
        cachedCount={cachedCount}
        toAnalyzeCount={toAnalyzeCount}
        completedCount={completedCount}
        failedCount={failedCount}
        status={queueStatus}
        concurrency={concurrency}
        isCollapsed={isCollapsed}
        onCollapsedChange={setIsCollapsed}
        onConcurrencyChange={setConcurrency}
        onRun={() => runQueuePreview()}
        onCancel={() => {
          stopQueuePreview();
          setQueueStatus("cancelled");
        }}
        onRetryFailed={() => runQueuePreview(true)}
        onClear={() => {
          resetQueuePreview();
          setQueuedKeys(new Set());
        }}
        onOpenConfig={() => setConfigurationOpen(true)}
      />
    </div>
  );
}
