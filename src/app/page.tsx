"use client";

import { BriefcaseBusiness, Database } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppHeader } from "@/components/layout/app-header";
import { Separator } from "@/components/ui/separator";
import type { AiMode } from "@/features/analysis/types";
import { AnalyticsSummary } from "@/features/analytics/components/analytics-summary";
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

export default function Home() {
  const [mode, setMode] = useState<AiMode>("demo");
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
            totalFiltered={mode === "demo" ? MOCK_OFFERS.length : 0}
            analyzedCount={analyzedCount}
            averageScore={averageScore}
            strongMatches={scores.filter((score) => score >= 75).length}
            distribution={distribution}
          />

          <section
            aria-labelledby="offers-heading"
            className="min-h-56 rounded-lg border border-dashed bg-card p-5 text-card-foreground"
          >
            <h2
              id="offers-heading"
              className="flex items-center gap-2 text-lg font-semibold"
            >
              <BriefcaseBusiness
                aria-hidden="true"
                className="size-5 text-muted-foreground"
              />
              Job offers
            </h2>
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
