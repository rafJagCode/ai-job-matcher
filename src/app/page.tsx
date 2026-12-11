"use client";

import { Database } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/layout/app-header";
import { Separator } from "@/components/ui/separator";
import type { AiMode } from "@/features/analysis/types";
import { AnalyticsSummary } from "@/features/analytics/components/analytics-summary";
import { OffersFilters } from "@/features/offers/components/offers-filters";
import { OfferFiltersSchema } from "@/features/offers/schemas";
import type { OfferSortField, SortDirection } from "@/features/offers/types";
import {
  DEMO_ANALYSES,
  INITIAL_DEMO_ANALYZED_KEYS,
} from "@/mocks/demo-analyses";
import { MOCK_OFFERS } from "@/mocks/offers";

const initialDemoScores = INITIAL_DEMO_ANALYZED_KEYS.flatMap((key) => {
  const analysis = DEMO_ANALYSES[key];
  return analysis ? [analysis.result.matchScore] : [];
});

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

export default function Home() {
  const [mode, setMode] = useState<AiMode>("demo");
  const [filters, setFilters] = useState(() => OfferFiltersSchema.parse({}));
  const [{ sortBy, sortDir }, setSort] = useState<{
    sortBy: OfferSortField;
    sortDir: SortDirection;
  }>({ sortBy: "publishedAt", sortDir: "desc" });
  const totalFiltered = mode === "demo" ? MOCK_OFFERS.length : 0;
  const scores = mode === "demo" ? initialDemoScores : [];
  const analyzedCount = scores.length;
  const averageScore = analyzedCount
    ? scores.reduce((sum, score) => sum + score, 0) / analyzedCount
    : null;
  const distribution = scoreBuckets.map(({ label, min, max }) => ({
    label,
    count: scores.filter((score) => score >= min && score <= max).length,
  }));

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        mode={mode}
        onModeChange={setMode}
        hasApiKey={false}
        onConfigureAi={() =>
          toast.info("AI configuration will be available in a later update.")
        }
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
              onSortChange={(sortBy, sortDir) => setSort({ sortBy, sortDir })}
              onResetFilters={() => setFilters(OfferFiltersSchema.parse({}))}
              onAddFilteredToQueue={() =>
                toast.info(
                  "Adding offers to the queue will be available in a later update.",
                )
              }
            />
            <div className="min-h-40" />
          </section>
        </main>

        <footer className="pb-5">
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
    </div>
  );
}
