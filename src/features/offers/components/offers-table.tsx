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
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  MapPin,
  Radio,
} from "lucide-react";
import { Fragment, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MatchScoreBadge } from "@/features/analysis/components/match-score-badge";
import type { OfferAnalysis } from "@/features/analysis/types";
import { cn } from "@/lib/utils";
import type {
  JobSource,
  OfferKey,
  OfferSortField,
  SortDirection,
  UnifiedOffer,
} from "../types";

type OffersTableProps = {
  offers: UnifiedOffer[];
  analysesByKey: Record<string, OfferAnalysis>;
  queuedKeys: Set<string>;
  page: number;
  pageSize: number;
  totalCount: number;
  sortBy: OfferSortField;
  sortDir: SortDirection;
  isLoading?: boolean;
  error?: string | null;
  onToggleQueue: (offerKey: OfferKey) => void;
  onToggleAllVisible: (offerKeys: OfferKey[], checked: boolean) => void;
  onSelectOffer: (offer: UnifiedOffer) => void;
  onPageChange: (page: number) => void;
  onSortChange: (sortBy: OfferSortField) => void;
  onResetFilters?: () => void;
  onRetry?: () => void;
};

const sourceNames: Record<JobSource, string> = {
  justjoin: "Just Join IT",
  solidjobs: "SolidJobs",
  theprotocol: "theprotocol.it",
};

const workModes = {
  remote: { label: "Remote", icon: Radio },
  hybrid: { label: "Hybrid", icon: Building2 },
  onsite: { label: "On-site", icon: MapPin },
  unknown: { label: "Unknown", icon: CircleHelp },
};

const salaryPeriods = {
  HOUR: "per hour",
  DAY: "per day",
  MONTH: "per month",
  YEAR: "per year",
};

const salaryNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const tagClass =
  "rounded-sm border px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground";
const checkboxClass = "not-data-checked:border-muted-foreground/75";
const rowClass =
  "cursor-pointer transition-colors hover:bg-muted/50 has-focus-visible:bg-muted/50";

function getOfferKey({ source, externalId }: UnifiedOffer): OfferKey {
  return `${source}:${externalId}`;
}

function CompanyAvatar({
  company,
  url,
}: {
  company: string;
  url: string | null;
}) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const initials = company
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return (
    <span
      aria-hidden="true"
      className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-xs font-semibold text-muted-foreground"
    >
      {initials || "?"}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- Scraped logo domains vary by offer.
        <img
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setLoadedUrl(url);
          }}
          src={url}
          alt=""
          loading="lazy"
          className={cn(
            "absolute inset-0 size-full bg-white object-contain",
            loadedUrl !== url && "opacity-0",
          )}
          onLoad={() => setLoadedUrl(url)}
          onError={() => setLoadedUrl(null)}
        />
      )}
    </span>
  );
}

function OfferHeading({ offer }: { offer: UnifiedOffer }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 md:items-center">
      <CompanyAvatar company={offer.company} url={offer.companyLogoUrl} />
      <div className="min-w-0 space-y-0.5">
        <button
          type="button"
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
  const { label, icon: Icon } = workModes[offer.workMode];

  return (
    <div className="space-y-0.5">
      <span className="flex items-center gap-1.5 text-xs font-medium">
        <Icon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        {label}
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

  if (min === null && max === null) {
    return <span className="text-xs text-muted-foreground">Not specified</span>;
  }

  const minLabel = min === null ? null : salaryNumber.format(min);
  const maxLabel = max === null ? null : salaryNumber.format(max);
  const amount =
    minLabel === null
      ? `Up to ${maxLabel}`
      : maxLabel === null
        ? `From ${minLabel}`
        : min === max
          ? minLabel
          : `${minLabel}–${maxLabel}`;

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

function OfferCheckbox({
  offer,
  queuedKeys,
  onToggleQueue,
}: Pick<OffersTableProps, "queuedKeys" | "onToggleQueue"> & {
  offer: UnifiedOffer;
}) {
  const key = getOfferKey(offer);

  return (
    <Checkbox
      aria-label={`Queue ${offer.title} at ${offer.company}`}
      checked={queuedKeys.has(key)}
      onCheckedChange={() => onToggleQueue(key)}
      onClick={(event) => event.stopPropagation()}
      className={checkboxClass}
    />
  );
}

function OfferScore({
  offer,
  analysesByKey,
  queuedKeys,
}: Pick<OffersTableProps, "analysesByKey" | "queuedKeys"> & {
  offer: UnifiedOffer;
}) {
  const key = getOfferKey(offer);

  return (
    <MatchScoreBadge
      score={analysesByKey[key]?.result.matchScore ?? null}
      status={queuedKeys.has(key) ? "queued" : undefined}
    />
  );
}

const features = tableFeatures({
  coreRowModel: getCoreRowModel(),
  tableMeta:
    metaHelper<
      Pick<OffersTableProps, "analysesByKey" | "queuedKeys" | "onToggleQueue">
    >(),
});

const columns: ColumnDef<typeof features, UnifiedOffer>[] = [
  {
    id: "queue",
    cell: ({ row, table }) =>
      table.options.meta && (
        <OfferCheckbox offer={row.original} {...table.options.meta} />
      ),
  },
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
    id: "open",
    cell: () => (
      <ChevronRight
        aria-hidden="true"
        className="size-4 text-muted-foreground"
      />
    ),
  },
];

function OffersPagination({
  page,
  pageSize,
  totalCount,
  rowCount,
  onPageChange,
}: Pick<
  OffersTableProps,
  "page" | "pageSize" | "totalCount" | "onPageChange"
> & {
  rowCount: number;
}) {
  const pageCount = Math.ceil(totalCount / pageSize);
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(first + rowCount - 1, totalCount);
  const windowStart = Math.max(1, Math.min(page - 1, pageCount - 2));
  const visiblePages = [
    ...new Set([1, windowStart, windowStart + 1, windowStart + 2, pageCount]),
  ].filter((number) => number <= pageCount);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-3 py-2.5 sm:px-5">
      <p aria-live="polite" className="text-xs text-muted-foreground">
        Showing{" "}
        <span className="font-medium text-foreground tabular-nums">
          {first}–{last}
        </span>{" "}
        of{" "}
        <span className="font-medium text-foreground tabular-nums">
          {totalCount}
        </span>{" "}
        offers
      </p>
      <nav
        aria-label="Offers pagination"
        className="flex flex-wrap items-center gap-0.5"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        {visiblePages.map((number, index) => (
          <Fragment key={number}>
            {index > 0 && number - (visiblePages[index - 1] ?? number) > 1 && (
              <span
                className="px-1 text-xs text-muted-foreground"
                aria-hidden="true"
              >
                …
              </span>
            )}
            <Button
              type="button"
              variant={number === page ? "outline" : "ghost"}
              size="icon-sm"
              className="font-mono text-xs tabular-nums"
              aria-label={`Page ${number}`}
              aria-current={number === page ? "page" : undefined}
              onClick={() => onPageChange(number)}
            >
              {number}
            </Button>
          </Fragment>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Next page"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </nav>
    </div>
  );
}

export function OffersTable({
  offers,
  analysesByKey,
  queuedKeys,
  page,
  pageSize,
  totalCount,
  sortBy,
  sortDir,
  isLoading,
  error,
  onToggleQueue,
  onToggleAllVisible,
  onSelectOffer,
  onPageChange,
  onSortChange,
  onResetFilters,
  onRetry,
}: OffersTableProps) {
  const meta = { analysesByKey, queuedKeys, onToggleQueue };
  const table = useReactTable({
    features,
    columns,
    data: offers,
    getRowId: getOfferKey,
    meta,
  });
  const rows = table.getRowModel().rows;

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

  const visibleKeys = rows.map(({ original }) => getOfferKey(original));
  const allQueued = visibleKeys.every((key) => queuedKeys.has(key));
  const someQueued = visibleKeys.some((key) => queuedKeys.has(key));
  const selectAll = (
    <Checkbox
      aria-label="Queue all offers on this page"
      checked={allQueued}
      indeterminate={someQueued && !allQueued}
      onCheckedChange={(checked) => onToggleAllVisible(visibleKeys, checked)}
      className={cn(
        checkboxClass,
        "data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-primary-foreground dark:data-indeterminate:bg-primary data-indeterminate:[&_[data-slot=checkbox-indicator]]:hidden",
      )}
    />
  );

  return (
    <>
      <table className="hidden w-full table-fixed text-left md:table">
        <caption className="sr-only">Job offers</caption>
        <colgroup>
          <col className="w-11 lg:w-13" />
          <col />
          <col className="w-[15%]" />
          <col className="w-[15%]" />
          <col className="w-[19%]" />
          <col className="w-30 lg:w-[16%]" />
          <col className="w-8 lg:w-13" />
        </colgroup>
        <thead className="border-b bg-muted/40 font-mono text-[0.6875rem] tracking-wide text-muted-foreground uppercase">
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
                    className={cn(
                      "h-9 pr-2 font-medium",
                      id === "queue" && "pl-4 lg:pl-5",
                    )}
                  >
                    {id === "queue" && selectAll}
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
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={() => onSelectOffer(row.original)}
              className={cn(rowClass, queuedKeys.has(row.id) && "bg-primary/5")}
            >
              {row.getAllCells().map((cell) => (
                <td
                  key={cell.id}
                  className={cn(
                    "h-[4.25rem] py-3 pr-2 align-middle",
                    cell.column.id === "queue" && "pl-4 lg:pl-5",
                  )}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-2.5 p-3 md:hidden">
        <label className="flex w-fit cursor-pointer items-center gap-2 px-1 py-1 text-xs text-muted-foreground">
          {selectAll}
          Queue all on this page
        </label>
        <ul className="space-y-2.5" aria-label="Job offers">
          {rows.map(({ id, original: offer }) => (
            <li
              key={id}
              onClick={() => onSelectOffer(offer)}
              className={cn(
                rowClass,
                "grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 rounded-lg border p-3",
                queuedKeys.has(id) && "border-primary/40 bg-primary/5",
              )}
            >
              <div className="pt-2">
                <OfferCheckbox offer={offer} {...meta} />
              </div>
              <OfferHeading offer={offer} />
              <ChevronRight
                aria-hidden="true"
                className="mt-2 size-4 text-muted-foreground"
              />
              <div className="col-start-2 col-end-4 space-y-2.5">
                <OfferScore offer={offer} {...meta} />
                <div className="grid grid-cols-2 gap-3">
                  <OfferWorkMode offer={offer} />
                  <OfferSalary offer={offer} />
                </div>
                {offer.skills.length > 0 && (
                  <OfferSkills skills={offer.skills} />
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <OffersPagination
        page={page}
        pageSize={pageSize}
        totalCount={totalCount}
        rowCount={rows.length}
        onPageChange={onPageChange}
      />
    </>
  );
}
