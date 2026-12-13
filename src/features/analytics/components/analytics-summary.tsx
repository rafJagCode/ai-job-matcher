"use client";

import {
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ChevronUp,
  Flame,
  ScanLine,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { type ReactNode, useId, useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  Rectangle,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsSkeleton } from "@/components/shared/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AnalyticsStats } from "../stats";

type AnalyticsSummaryProps = Omit<AnalyticsStats, "totalFiltered"> & {
  isLoading?: boolean;
};

type MetricCardProps = {
  title: string;
  description: string;
  icon: LucideIcon;
  children: ReactNode;
};

function MetricCard({
  title,
  description,
  icon: Icon,
  children,
}: MetricCardProps) {
  return (
    <Card className="min-h-28 justify-between gap-2 rounded-lg border px-3 py-3.5 ring-0 lg:min-h-32 lg:px-4">
      <h3 className="flex items-center gap-2 text-[0.8125rem] leading-tight font-medium text-muted-foreground">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        {title}
      </h3>
      <div className="space-y-1">
        <p className="text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums lg:text-[2rem]">
          {children}
        </p>
        <p className="font-mono text-[0.625rem] text-muted-foreground">
          {description}
        </p>
      </div>
    </Card>
  );
}

const subscribeToMount = () => () => {};

function ScoreDistribution({
  distribution,
}: Pick<AnalyticsSummaryProps, "distribution">) {
  const isMounted = useSyncExternalStore(
    subscribeToMount,
    () => true,
    () => false,
  );
  const maxCount = Math.max(1, ...distribution.map(({ count }) => count));

  return (
    <Card className="col-span-2 gap-2 rounded-lg border px-3 py-3.5 ring-0 lg:col-span-1 lg:px-4">
      <h3 className="flex items-center gap-2 text-[0.8125rem] leading-tight font-medium text-muted-foreground">
        <ChartNoAxesColumnIncreasing
          aria-hidden="true"
          className="size-3.5 shrink-0"
        />
        Score distribution
      </h3>
      <div
        role="img"
        aria-label={`Offer counts by score. ${distribution
          .map(({ label, count }) => `${label}: ${count}`)
          .join(". ")}`}
      >
        <div
          aria-hidden="true"
          className="grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] gap-2.5 font-mono text-[0.625rem] leading-none text-muted-foreground tabular-nums"
        >
          <div className="flex flex-col justify-around">
            {distribution.map(({ label }) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="h-16 min-w-0">
            {isMounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={distribution}
                  layout="vertical"
                  margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
                  accessibilityLayer={false}
                >
                  <XAxis type="number" domain={[0, maxCount]} hide />
                  <YAxis type="category" dataKey="label" hide />
                  <Bar
                    dataKey="count"
                    barSize={6}
                    fill="var(--primary)"
                    radius={2}
                    background={{ fill: "var(--muted)", radius: 2 }}
                    shape={<Rectangle />}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-col justify-around text-right">
            {distribution.map(({ label, count }) => (
              <span key={label}>{count}</span>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

export function AnalyticsSummary({
  passedCount,
  screenedCount,
  analyzedCount,
  averageScore,
  strongMatches,
  distribution,
  isLoading = false,
}: AnalyticsSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const headingId = useId();
  const contentId = useId();
  const Chevron = isExpanded ? ChevronUp : ChevronDown;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2
          id={headingId}
          className="flex items-center gap-2 font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase"
        >
          <ChartNoAxesColumnIncreasing
            aria-hidden="true"
            className="size-4 shrink-0"
          />
          Analytics overview
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={isExpanded}
          aria-controls={contentId}
          className="text-xs font-normal text-muted-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted"
          onClick={() => setIsExpanded((expanded) => !expanded)}
        >
          {isExpanded ? "Collapse" : "Expand"}
          <Chevron aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
      <div id={contentId} hidden={!isExpanded}>
        {isExpanded &&
          (isLoading ? (
            <AnalyticsSkeleton />
          ) : (
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-5 lg:gap-3">
              <MetricCard
                title="Passed screening"
                description={
                  screenedCount > 0
                    ? `of ${screenedCount} screened`
                    : "No offers screened yet"
                }
                icon={Sparkles}
              >
                {passedCount}
              </MetricCard>
              <MetricCard
                title="Analyzed"
                description="Offers scored"
                icon={ScanLine}
              >
                {analyzedCount}
              </MetricCard>
              <MetricCard
                title="Avg. match score"
                description="Out of 100"
                icon={Target}
              >
                {averageScore === null ? (
                  "—"
                ) : (
                  <>
                    {averageScore}{" "}
                    <span className="font-mono text-xs font-normal tracking-normal text-muted-foreground">
                      /100
                    </span>
                  </>
                )}
              </MetricCard>
              <MetricCard
                title="Strong matches"
                description="Score of 75+"
                icon={Flame}
              >
                {strongMatches}
              </MetricCard>
              <ScoreDistribution distribution={distribution} />
            </div>
          ))}
      </div>
    </section>
  );
}
