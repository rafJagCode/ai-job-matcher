"use client";

import {
  type ColumnDef,
  createCoreRowModel as getCoreRowModel,
  flexRender,
  metaHelper,
  tableFeatures,
  useTable as useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  Check,
  ChevronRight,
  CircleHelp,
  MapPin,
  Plus,
  Radio,
} from "lucide-react";
import type { MouseEvent } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { MatchScoreBadge } from "@/features/analysis/components/match-score-badge";
import type {
  AnalysisQueueItem,
  OfferAnalysis,
  OfferDecision,
} from "@/features/analysis/types";
import { cn } from "@/lib/utils";
import type {
  OfferKey,
  OfferSortField,
  SortDirection,
  UnifiedOffer,
} from "../types";
import { CompanyAvatar } from "./company-avatar";
import { OfferDecisionBadge } from "./offer-decision-badge";
import {
  formatSalaryAmount,
  getOfferKey,
  salaryPeriods,
  sourceNames,
  workModeLabels,
} from "./offer-display";

type OffersTableProps = {
  offers: UnifiedOffer[];
  analysesByKey: Record<string, OfferAnalysis>;
  decisionsByKey?: Record<string, OfferDecision>;
  queuedKeys: Set<string>;
  queueItems: Record<string, AnalysisQueueItem>;
  page: number;
  pageSize: number;
  totalCount: number;
  sortBy: OfferSortField;
  sortDir: SortDirection;
  isLoading?: boolean;
  error?: string | null;
  onToggleQueue: (offerKey: OfferKey) => void;
  onSelectOffer: (offer: UnifiedOffer) => void;
  onPageChange: (page: number) => void;
  onSortChange: (sortBy: OfferSortField) => void;
  onResetFilters?: () => void;
  onRetry?: () => void;
};

const workModeIcons = {
  remote: Radio,
  hybrid: Building2,
  onsite: MapPin,
  unknown: CircleHelp,
};

const tagClass =
  "rounded-sm border px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground";
const rowClass =
  "cursor-pointer transition-colors hover:bg-muted/50 has-focus-visible:bg-muted/50";

function OfferHeading({ offer }: { offer: UnifiedOffer }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 md:items-center">
      <CompanyAvatar company={offer.company} url={offer.companyLogoUrl} />
      <div className="min-w-0 space-y-0.5">
        <button
          type="button"
          aria-haspopup="dialog"
          className="block cursor-pointer rounded-sm text-left text-sm leading-snug font-semibold wrap-break-word outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {offer.title}
          <span className="sr-only"> at {offer.company}</span>
        </button>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="wrap-break-word">{offer.company}</span>
          <span className={cn(tagClass, "leading-none whitespace-nowrap")}>
            {sourceNames[offer.source]}
          </span>
        </div>
      </div>
    </div>
  );
}

function OfferWorkMode({ offer }: { offer: UnifiedOffer }) {
  const Icon = workModeIcons[offer.workMode];

  return (
    <div className="space-y-0.5">
      <span className="flex items-center gap-1.5 text-xs font-medium">
        <Icon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        {workModeLabels[offer.workMode]}
      </span>
      <p className="text-xs wrap-break-word text-muted-foreground">
        {offer.locations.join(", ") || "Location unspecified"}
      </p>
    </div>
  );
}

function OfferSalary({ offer }: { offer: UnifiedOffer }) {
  const firstSalary = offer.salaries[0];
  const salary =
    firstSalary && (firstSalary.min !== null || firstSalary.max !== null)
      ? firstSalary
      : {
          min: offer.salaryMonthlyMin,
          max: offer.salaryMonthlyMax,
          currency: offer.salaryCurrency,
          period: "MONTH" as const,
        };
  const { min, max, currency, period } = salary;
  const amount = formatSalaryAmount(min, max);

  if (amount === null) {
    return <span className="text-xs text-muted-foreground">Not specified</span>;
  }

  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium tabular-nums">
        {amount}
        {currency && <> {currency}</>}
      </p>
      <p className="text-xs text-muted-foreground">{salaryPeriods[period]}</p>
    </div>
  );
}

function OfferSkills({ skills }: { skills: UnifiedOffer["skills"] }) {
  if (skills.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        —<span className="sr-only"> No skills listed</span>
      </span>
    );
  }

  const visibleSkills = skills.slice(0, 2);
  const remainingCount = skills.length - visibleSkills.length;

  return (
    <ul className="flex flex-wrap items-center gap-1" aria-label="Tech skills">
      {visibleSkills.map((skill, index) => (
        <li
          key={`${skill.name}-${index}`}
          className={cn(tagClass, "max-w-full bg-muted/40 wrap-break-word")}
        >
          {skill.name}
        </li>
      ))}
      {remainingCount > 0 && (
        <li className={tagClass}>
          +{remainingCount}
          <span className="sr-only"> more skills</span>
        </li>
      )}
    </ul>
  );
}

function OfferQueueButton({
  offer,
  queuedKeys,
  onToggleQueue,
}: Pick<OffersTableProps, "queuedKeys" | "onToggleQueue"> & {
  offer: UnifiedOffer;
}) {
  const offerKey = getOfferKey(offer);
  const queued = queuedKeys.has(offerKey);
  const Icon = queued ? Check : Plus;
  const label = queued ? "Added" : "Add";

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={`${label} ${offer.title} at ${offer.company} to analysis queue`}
      aria-pressed={queued}
      className={cn(
        "w-20 rounded-full",
        queued &&
          "border-amber-500/40 bg-amber-500/10 text-amber-900 hover:bg-amber-500/20 hover:text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200 dark:hover:bg-amber-400/20 dark:hover:text-amber-200",
      )}
      onClick={(event) => {
        event.stopPropagation();
        onToggleQueue(offerKey);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.stopPropagation();
        }
      }}
    >
      <Icon aria-hidden="true" />
      {label}
    </Button>
  );
}

function OfferScore({
  offer,
  analysesByKey,
  decisionsByKey,
  queueItems,
}: Pick<OffersTableProps, "analysesByKey" | "decisionsByKey" | "queueItems"> & {
  offer: UnifiedOffer;
}) {
  const key = getOfferKey(offer);
  const decision = decisionsByKey?.[key];

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <MatchScoreBadge
        score={analysesByKey[key]?.result.matchScore ?? null}
        status={queueItems[key]?.status}
      />
      {decision && <OfferDecisionBadge decision={decision} />}
    </div>
  );
}

const features = tableFeatures({
  coreRowModel: getCoreRowModel(),
  tableMeta:
    metaHelper<
      Pick<
        OffersTableProps,
        | "analysesByKey"
        | "decisionsByKey"
        | "queuedKeys"
        | "queueItems"
        | "onToggleQueue"
      >
    >(),
});

const columns: ColumnDef<typeof features, UnifiedOffer>[] = [
  {
    id: "title",
    header: "Job offer",
    cell: ({ row }) => <OfferHeading offer={row.original} />,
  },
  {
    id: "workMode",
    header: "Work mode",
    cell: ({ row }) => <OfferWorkMode offer={row.original} />,
  },
  {
    id: "salary",
    header: "Salary",
    cell: ({ row }) => <OfferSalary offer={row.original} />,
  },
  {
    id: "skills",
    header: "Tech skills",
    cell: ({ row }) => <OfferSkills skills={row.original.skills} />,
  },
  {
    id: "matchScore",
    header: "Match score",
    cell: ({ row, table }) =>
      table.options.meta && (
        <OfferScore offer={row.original} {...table.options.meta} />
      ),
  },
  {
    id: "queue",
    header: "Queue",
    cell: ({ row, table }) =>
      table.options.meta && (
        <OfferQueueButton offer={row.original} {...table.options.meta} />
      ),
  },
  {
    id: "open",
    cell: () => (
      <ChevronRight
        aria-hidden="true"
        className="size-4 text-muted-foreground"
      />
    ),
  },
];

export function OffersTable({
  offers,
  analysesByKey,
  decisionsByKey,
  queuedKeys,
  queueItems,
  page,
  pageSize,
  totalCount,
  sortBy,
  sortDir,
  isLoading,
  error,
  onToggleQueue,
  onSelectOffer,
  onPageChange,
  onSortChange,
  onResetFilters,
  onRetry,
}: OffersTableProps) {
  const meta = {
    analysesByKey,
    decisionsByKey,
    queuedKeys,
    queueItems,
    onToggleQueue,
  };
  const table = useReactTable({
    features,
    columns,
    data: offers,
    getRowId: getOfferKey,
    meta,
  });
  const rows = table.getRowModel().rows;

  function openOffer(event: MouseEvent<HTMLElement>, offer: UnifiedOffer) {
    event.currentTarget
      .querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')
      ?.focus({ preventScroll: true });
    onSelectOffer(offer);
  }

  if (isLoading) {
    return (
      <div className="p-3 sm:p-5">
        <OffersTableSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3 sm:p-5">
        <ErrorState
          title="Could not load offers"
          description={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  if (offers.length === 0) {
    return (
      <div className="p-3 sm:p-5">
        <EmptyState
          title="No job offers"
          description={
            onResetFilters
              ? "Try adjusting your filters."
              : "Offers will appear here when available."
          }
          actionLabel="Clear filters"
          onAction={onResetFilters}
        />
      </div>
    );
  }

  return (
    <>
      <table className="hidden w-full table-fixed text-left md:table">
        <caption className="sr-only">Job offers</caption>
        <colgroup>
          <col />
          <col className="w-[15%]" />
          <col className="w-[15%]" />
          <col className="w-[15%] lg:w-[19%]" />
          <col className="w-30 lg:w-[16%]" />
          <col className="w-22" />
          <col className="w-8 lg:w-13" />
        </colgroup>
        <thead className="border-b bg-muted/40 text-xs font-medium tracking-wider text-muted-foreground uppercase">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const id = header.column.id;
                const sortable = id === "salary" || id === "matchScore";
                const active = sortable && sortBy === id;
                const SortIcon = active
                  ? sortDir === "asc"
                    ? ArrowUp
                    : ArrowDown
                  : ArrowUpDown;
                const label = flexRender(
                  header.column.columnDef.header,
                  header.getContext(),
                );

                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      active
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className="h-9 pr-2 font-medium first:pl-4 lg:first:pl-5"
                  >
                    {id === "open" && (
                      <span className="sr-only">Open offer</span>
                    )}
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(id)}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-sm text-left uppercase hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          active && "text-foreground",
                        )}
                      >
                        {label}
                        <SortIcon
                          aria-hidden="true"
                          className="size-3 shrink-0"
                        />
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={(event) => openOffer(event, row.original)}
              className={cn(
                rowClass,
                "border-b last:border-b-0",
                queuedKeys.has(row.id) && "bg-primary/5",
              )}
            >
              {row.getAllCells().map((cell) => (
                <td
                  key={cell.id}
                  className="h-[4.25rem] py-3 pr-2 align-middle first:pl-4 lg:first:pl-5"
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="space-y-2.5 p-3 md:hidden" aria-label="Job offers">
        {rows.map(({ id, original: offer }) => (
          <li
            key={id}
            onClick={(event) => openOffer(event, offer)}
            className={cn(
              rowClass,
              "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 rounded-lg border p-3",
              queuedKeys.has(id) && "border-primary/40 bg-primary/5",
            )}
          >
            <OfferHeading offer={offer} />
            <ChevronRight
              aria-hidden="true"
              className="mt-2 size-4 text-muted-foreground"
            />
            <div className="col-span-2 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <OfferScore offer={offer} {...meta} />
                <OfferQueueButton offer={offer} {...meta} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <OfferWorkMode offer={offer} />
                <OfferSalary offer={offer} />
              </div>
              {offer.skills.length > 0 && <OfferSkills skills={offer.skills} />}
            </div>
          </li>
        ))}
      </ul>

      <TablePagination
        page={page}
        pageSize={pageSize}
        totalCount={totalCount}
        onPageChange={onPageChange}
      />
    </>
  );
}
