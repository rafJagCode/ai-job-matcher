"use client";

import { CircleAlert, Clock3, LoaderCircle, Signal } from "lucide-react";
import type { AnalysisItemStatus } from "@/features/analysis/types";
import { cn } from "@/lib/utils";

const indicators = {
  running: { label: "Analyzing", icon: LoaderCircle },
  queued: { label: "Queued", icon: Clock3 },
  error: { label: "Analysis failed", icon: CircleAlert },
} as const;

export function MatchScoreBadge({
  score,
  status,
  showEmptyScore = true,
}: {
  score: number | null;
  status?: AnalysisItemStatus;
  showEmptyScore?: boolean;
}) {
  const indicator =
    status === "running" || status === "queued" || status === "error"
      ? indicators[status]
      : null;
  const IndicatorIcon = indicator?.icon;

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
      {(score !== null || showEmptyScore) && (
        <span
          className={cn(
            "inline-flex h-6 items-center gap-1 rounded-full border border-transparent px-2 font-mono text-[0.6875rem] whitespace-nowrap tabular-nums",
            score === null &&
              "border-dashed border-border text-muted-foreground",
            score !== null &&
              (score >= 75
                ? "bg-emerald-100/70 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
                : score >= 50
                  ? "bg-amber-100/80 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300"
                  : "bg-rose-100/70 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300"),
          )}
        >
          {score === null ? (
            <>
              <span aria-hidden="true">—</span> Not analyzed
            </>
          ) : (
            <>
              <Signal aria-hidden="true" className="size-3.5" />
              <span>
                <span className="font-semibold">{score}</span> / 100
              </span>
            </>
          )}
        </span>
      )}
      {indicator && IndicatorIcon && (
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[0.6875rem] whitespace-nowrap text-muted-foreground",
            status === "error" && "text-rose-800 dark:text-rose-300",
          )}
        >
          <IndicatorIcon
            aria-hidden="true"
            className={cn(
              "size-3",
              status === "running" && "motion-safe:animate-spin",
            )}
          />
          {indicator.label}
        </span>
      )}
    </span>
  );
}
