"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  BriefcaseBusiness,
  ChevronDown,
  ListPlus,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DecisionScreeningResult } from "@/features/analysis/hooks/use-decision-screening";
import { isKeyConfigurationError } from "@/features/analysis/request-error";
import type { AiMode, OpenRouterModelId } from "@/features/analysis/types";
import { cn } from "@/lib/utils";
import type {
  DecisionFilter,
  EmploymentType,
  ExperienceLevel,
  JobSource,
  OfferFilters,
  OfferSortField,
  QueueFilter,
  SortDirection,
  WorkMode,
} from "../types";

type OffersFiltersProps = {
  filters: OfferFilters;
  sortBy: OfferSortField;
  sortDir: SortDirection;
  totalFiltered: number;
  availableLocations: string[];
  availableSkills: string[];
  onFiltersChange: (next: OfferFilters) => void;
  onSortChange: (sortBy: OfferSortField, sortDir: SortDirection) => void;
  onResetFilters: () => void;
  onAddFilteredToQueue: () => void;
  pendingQueuedCount: number;
  onClearPending: () => void;
  areFilteredActionsDisabled: boolean;
  mode: AiMode;
  hasApiKey?: boolean;
  decisionModelId: OpenRouterModelId;
  onRunDecisionScreening: () => void;
  onCancelDecisionScreening: () => void;
  onOpenConfig: () => void;
} & Pick<
  DecisionScreeningResult,
  | "decisionStatus"
  | "decisionTotal"
  | "decisionCompleted"
  | "decisionPassed"
  | "decisionFailed"
  | "decisionLastError"
  | "decisionLastErrorCode"
>;

type FilterOption<Value extends string> = { value: Value; label: string };

const workModeOptions: FilterOption<WorkMode>[] = [
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
  { value: "remote", label: "Remote" },
  { value: "unknown", label: "Unknown" },
];

const contractOptions: FilterOption<EmploymentType>[] = [
  { value: "B2B", label: "B2B" },
  { value: "EMPLOYMENT", label: "Employment contract" },
  { value: "MANDATE", label: "Mandate contract" },
  { value: "SPECIFIC_TASK", label: "Specific-task contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "OTHER", label: "Other" },
];

const experienceOptions: FilterOption<ExperienceLevel>[] = [
  { value: "intern", label: "Intern" },
  { value: "junior", label: "Junior" },
  { value: "mid", label: "Mid" },
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead" },
  { value: "expert", label: "Expert" },
];

const sourceOptions: FilterOption<JobSource>[] = [
  { value: "justjoin", label: "Just Join IT" },
  { value: "solidjobs", label: "SolidJobs" },
  { value: "theprotocol", label: "theprotocol.it" },
];

const queueOptions: FilterOption<QueueFilter>[] = [
  { value: "all", label: "All" },
  { value: "added", label: "Added" },
  { value: "not_added", label: "Not added" },
];

const decisionOptions: FilterOption<DecisionFilter>[] = [
  { value: "all", label: "All" },
  { value: "passed", label: "Passed" },
  { value: "rejected", label: "Rejected" },
  { value: "unscreened", label: "Unscreened" },
];

const sortOptions: FilterOption<OfferSortField>[] = [
  { value: "publishedAt", label: "Published date" },
  { value: "matchScore", label: "Match score" },
  { value: "screeningScore", label: "Screening score" },
  { value: "salary", label: "Salary" },
];

const activePillClass =
  "border-primary/60 bg-primary/15 hover:bg-primary/25 aria-expanded:bg-primary/15 aria-expanded:hover:bg-primary/25 dark:border-primary/60 dark:bg-primary/15 dark:hover:bg-primary/25";

const segmentedButtonClass =
  "rounded-full text-muted-foreground aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:shadow-xs";

function FilterCount({ count }: { count: number }) {
  return count > 0 ? (
    <Badge
      variant="secondary"
      className="h-4 rounded-sm px-1 font-mono text-[0.625rem] tabular-nums"
    >
      {count}
    </Badge>
  ) : null;
}

function FilterPopover({
  label,
  title,
  count,
  onOpenChange,
  children,
}: {
  label: string;
  title: string;
  count: number;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className={cn("text-xs", count > 0 && activePillClass)}
          />
        }
      >
        {label}
        <FilterCount count={count} />
        <ChevronDown
          aria-hidden="true"
          className="size-3 text-muted-foreground"
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-60 max-w-[calc(100vw-2rem)] border p-3 ring-0"
      >
        <PopoverTitle className="text-sm font-semibold">{title}</PopoverTitle>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function FilterCheckbox({
  label,
  checked,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted">
      <Checkbox
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="not-data-checked:border-muted-foreground/75"
      />
      <span className="min-w-0 wrap-break-word">{label}</span>
    </label>
  );
}

type MultiSelectFilterProps<Value extends string> = {
  label: string;
  options: FilterOption<Value>[];
  selected: Value[];
  onSelectionChange: (values: Value[]) => void;
  searchLabel?: string;
};

function MultiSelectFilter<Value extends string>({
  label,
  options,
  selected,
  onSelectionChange,
  searchLabel,
}: MultiSelectFilterProps<Value>) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const visibleOptions = options.filter(({ label }) =>
    label.toLowerCase().includes(normalizedQuery),
  );

  return (
    <FilterPopover
      label={label}
      title={`Select ${label.toLowerCase()}`}
      count={selected.length}
      onOpenChange={(open) => {
        if (open) setQuery("");
      }}
    >
      {searchLabel && (
        <Input
          type="search"
          aria-label={searchLabel}
          placeholder={`${searchLabel}...`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      <div className="max-h-[min(13rem,40dvh)] space-y-0.5 overflow-y-auto p-1">
        {visibleOptions.length === 0 && (
          <p role="status" className="px-1 py-2 text-sm text-muted-foreground">
            {normalizedQuery ? "No matching options" : "No options available"}
          </p>
        )}
        {visibleOptions.map(({ value, label }) => (
          <FilterCheckbox
            key={value}
            label={label}
            checked={selected.includes(value)}
            onCheckedChange={(checked) =>
              onSelectionChange(
                checked
                  ? [...selected, value]
                  : selected.filter((item) => item !== value),
              )
            }
          />
        ))}
      </div>
    </FilterPopover>
  );
}

export function OffersFilters({
  filters,
  sortBy,
  sortDir,
  totalFiltered,
  availableLocations,
  availableSkills,
  onFiltersChange,
  onSortChange,
  onResetFilters,
  onAddFilteredToQueue,
  pendingQueuedCount,
  onClearPending,
  areFilteredActionsDisabled,
  mode,
  hasApiKey,
  decisionModelId,
  onRunDecisionScreening,
  onCancelDecisionScreening,
  onOpenConfig,
  decisionStatus,
  decisionTotal,
  decisionCompleted,
  decisionPassed,
  decisionFailed,
  decisionLastError,
  decisionLastErrorCode,
}: OffersFiltersProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const [isClearPendingOpen, setIsClearPendingOpen] = useState(false);
  const filtersId = useId();
  const salaryId = useId();
  const screeningHeadingId = useId();
  const salaryCount =
    Number(filters.salaryMin !== null) + Number(filters.onlyWithSalary);
  const activeFilterCount = [
    filters.workModes.length,
    filters.employmentTypes.length,
    filters.experienceLevels.length,
    filters.sources.length,
    filters.locations.length,
    filters.skills.length,
    salaryCount,
    filters.onlyAnalyzed,
    filters.queueFilter !== "all",
  ].filter(Boolean).length;
  const hasActiveFilters =
    activeFilterCount > 0 ||
    filters.search !== "" ||
    filters.salaryMax !== null ||
    filters.decisionFilter !== "all";
  const nextSortDir = sortDir === "asc" ? "desc" : "asc";
  const SortIcon = sortDir === "asc" ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  const isScreening = decisionStatus === "running";
  const needsKey = mode === "live" && !hasApiKey;
  const decisionNotice = needsKey
    ? "API key required."
    : (decisionLastError ??
      (decisionFailed > 0 ? "Decision screening failed." : null));
  const DecisionNoticeIcon = needsKey ? AlertTriangle : AlertCircle;
  const decisionProcessed = decisionCompleted + decisionFailed;
  const decisionRejected = decisionCompleted - decisionPassed;
  const disableFilteredActions =
    totalFiltered === 0 || areFilteredActionsDisabled;

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      const target = event.target;
      if (
        event.key !== "/" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            target.closest(
              "input, textarea, select, [role='textbox'], [role='combobox']",
            )))
      ) {
        return;
      }

      event.preventDefault();
      searchRef.current?.focus();
    }

    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  return (
    <div className="border-b">
      <div className="flex flex-col gap-3 p-3 sm:px-5 sm:pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BriefcaseBusiness
              aria-hidden="true"
              className="size-4.5 text-muted-foreground"
            />
            <h2 className="font-semibold tracking-tight sm:text-lg">
              Job offers
            </h2>
            <Badge
              variant="secondary"
              className="rounded-sm border-border px-1.5 font-mono text-[0.625rem] tabular-nums"
              aria-label={`${totalFiltered} offers`}
            >
              {totalFiltered}
            </Badge>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button
              type="button"
              size="lg"
              className={cn(
                "grow text-xs sm:text-sm",
                pendingQueuedCount > 0 && "basis-full sm:basis-auto",
              )}
              onClick={onAddFilteredToQueue}
              disabled={disableFilteredActions}
            >
              <ListPlus aria-hidden="true" className="size-4" />
              Add filtered to analysis
            </Button>
            {pendingQueuedCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="grow text-xs sm:text-sm"
                aria-haspopup="dialog"
                onClick={() => setIsClearPendingOpen(true)}
              >
                Clear pending ({pendingQueuedCount})
              </Button>
            )}
            <Link
              href="/analysis"
              prefetch={false}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "grow text-xs sm:text-sm",
              )}
            >
              Go to analysis →
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="relative col-span-2 md:col-span-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={searchRef}
              type="search"
              aria-label="Search job offers"
              aria-keyshortcuts="/"
              placeholder="Search roles, companies, or skills..."
              value={filters.search}
              onChange={(event) =>
                onFiltersChange({ ...filters, search: event.target.value })
              }
              className="pr-8 pl-8"
            />
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm border px-1 font-mono text-[0.625rem] leading-3.5 text-muted-foreground"
            >
              /
            </kbd>
          </div>
          <div className="flex items-center gap-1.5">
            <Select<OfferSortField>
              items={sortOptions}
              value={sortBy}
              onValueChange={(value) => {
                if (value !== null) onSortChange(value, sortDir);
              }}
            >
              <SelectTrigger
                aria-label="Sort offers by"
                className="w-34 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" alignItemWithTrigger={false}>
                <SelectGroup>
                  {sortOptions.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={
                sortDir === "asc"
                  ? "Sort ascending. Switch to descending"
                  : "Sort descending. Switch to ascending"
              }
              onClick={() => onSortChange(sortBy, nextSortDir)}
            >
              <SortIcon aria-hidden="true" />
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            className="text-xs md:hidden"
            aria-expanded={areFiltersOpen}
            aria-controls={filtersId}
            onClick={() => setAreFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" className="size-3.5" />
            Filters
            <FilterCount count={activeFilterCount} />
          </Button>
        </div>
      </div>

      <div
        id={filtersId}
        className={cn("md:block", !areFiltersOpen && "hidden")}
      >
        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-3 sm:px-5">
          <MultiSelectFilter
            label="Work mode"
            options={workModeOptions}
            selected={filters.workModes}
            onSelectionChange={(workModes) =>
              onFiltersChange({ ...filters, workModes })
            }
          />
          <MultiSelectFilter
            label="Contract"
            options={contractOptions}
            selected={filters.employmentTypes}
            onSelectionChange={(employmentTypes) =>
              onFiltersChange({ ...filters, employmentTypes })
            }
          />
          <MultiSelectFilter
            label="Experience"
            options={experienceOptions}
            selected={filters.experienceLevels}
            onSelectionChange={(experienceLevels) =>
              onFiltersChange({ ...filters, experienceLevels })
            }
          />
          <MultiSelectFilter
            label="Source"
            options={sourceOptions}
            selected={filters.sources}
            onSelectionChange={(sources) =>
              onFiltersChange({ ...filters, sources })
            }
          />
          <MultiSelectFilter
            label="Location"
            options={availableLocations.map((location) => ({
              value: location,
              label: location,
            }))}
            selected={filters.locations}
            onSelectionChange={(locations) =>
              onFiltersChange({ ...filters, locations })
            }
            searchLabel={
              availableLocations.length > 6 ? "Search locations" : undefined
            }
          />
          <MultiSelectFilter
            label="Skills"
            options={availableSkills.map((skill) => ({
              value: skill,
              label: skill,
            }))}
            selected={filters.skills}
            onSelectionChange={(skills) =>
              onFiltersChange({ ...filters, skills })
            }
            searchLabel="Search skills"
          />
          <FilterPopover
            label="Min. salary"
            title="Minimum salary"
            count={salaryCount}
          >
            <div className="space-y-1.5">
              <label
                htmlFor={salaryId}
                className="cursor-pointer text-xs text-muted-foreground"
              >
                Min. monthly salary (PLN, approx.)
              </label>
              <Input
                id={salaryId}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                placeholder="e.g. 15000"
                value={filters.salaryMin ?? ""}
                onChange={({ currentTarget }) => {
                  const { value, valueAsNumber, validity } = currentTarget;
                  if (validity.badInput || validity.rangeUnderflow) return;
                  onFiltersChange({
                    ...filters,
                    salaryMin: value === "" ? null : valueAsNumber,
                  });
                }}
              />
            </div>
            <FilterCheckbox
              label="Only with salary"
              checked={filters.onlyWithSalary}
              onCheckedChange={(onlyWithSalary) =>
                onFiltersChange({ ...filters, onlyWithSalary })
              }
            />
          </FilterPopover>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              className="text-xs font-normal text-muted-foreground"
              onClick={() => {
                onResetFilters();
                searchRef.current?.focus();
              }}
            >
              Clear filters
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t px-3 py-2.5 sm:gap-x-2 sm:px-5">
          <h3 className="text-sm font-medium">Analysis</h3>
          <div
            role="group"
            aria-label="Analysis queue"
            className="inline-flex items-center gap-0.5 rounded-full border bg-muted p-0.5"
          >
            {queueOptions.map(({ value, label }) => (
              <Button
                key={value}
                type="button"
                size="xs"
                variant="ghost"
                className={cn(segmentedButtonClass, "px-1 sm:px-2")}
                aria-pressed={filters.queueFilter === value}
                onClick={() =>
                  onFiltersChange({ ...filters, queueFilter: value })
                }
              >
                {label}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "rounded-full px-2 text-xs sm:px-2.5",
              filters.onlyAnalyzed && activePillClass,
            )}
            aria-pressed={filters.onlyAnalyzed}
            onClick={() =>
              onFiltersChange({
                ...filters,
                onlyAnalyzed: !filters.onlyAnalyzed,
              })
            }
          >
            Analyzed only
          </Button>
        </div>
      </div>

      <section
        aria-labelledby={screeningHeadingId}
        className="flex flex-col gap-x-4 gap-y-2 border-t bg-muted/20 px-3 py-2.5 sm:px-5 md:flex-row"
      >
        <div className="min-w-0 md:flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id={screeningHeadingId}
              className="flex items-center gap-1.5 text-sm font-semibold"
            >
              <Sparkles
                aria-hidden="true"
                className="size-4 shrink-0 text-primary"
              />
              AI Decision Filter
            </h3>
            <Badge
              variant="secondary"
              className="h-auto max-w-full border-border font-mono text-[0.6875rem] wrap-anywhere whitespace-normal"
            >
              {mode === "demo" ? "Demo" : decisionModelId}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Uses the decision model and screening prompt to mark filtered offers
            Pass or Reject before deep analysis.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant={isScreening ? "outline" : "default"}
              size="sm"
              onClick={
                isScreening ? onCancelDecisionScreening : onRunDecisionScreening
              }
              disabled={!isScreening && (disableFilteredActions || needsKey)}
            >
              {isScreening ? "Cancel" : "Run decision filter"}
            </Button>
            {decisionNotice && (
              <div
                className={cn(
                  "inline-flex max-w-full min-w-0 flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs",
                  needsKey
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-300"
                    : "border-destructive/50 bg-destructive/10 text-destructive",
                )}
              >
                <p
                  role={needsKey ? "status" : "alert"}
                  className="flex min-w-0 items-center gap-2"
                >
                  <DecisionNoticeIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                  />
                  <span className="wrap-anywhere">{decisionNotice}</span>
                </p>
                {mode === "live" &&
                  (needsKey ||
                    isKeyConfigurationError(decisionLastErrorCode)) && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={onOpenConfig}
                    >
                      Configure key
                    </Button>
                  )}
              </div>
            )}
            {isScreening && (
              <div className="w-full space-y-1.5 text-xs text-muted-foreground tabular-nums sm:w-auto">
                <p role="status">
                  Screening {decisionProcessed} / {decisionTotal} ·{" "}
                  {decisionPassed} passed · {decisionRejected} rejected
                </p>
                <Progress
                  aria-label="Screening progress"
                  max={decisionTotal}
                  value={decisionProcessed}
                />
              </div>
            )}
          </div>
        </div>
        <div
          role="group"
          aria-label="Decision"
          className="flex max-w-full flex-wrap items-center gap-0.5 rounded-full border bg-muted p-0.5 md:shrink-0 md:self-start"
        >
          {decisionOptions.map(({ value, label }) => (
            <Button
              key={value}
              type="button"
              size="xs"
              variant="ghost"
              className={cn(
                segmentedButtonClass,
                "flex-1 px-1.5 md:flex-none md:px-2",
              )}
              aria-pressed={filters.decisionFilter === value}
              onClick={() =>
                onFiltersChange({ ...filters, decisionFilter: value })
              }
            >
              {label}
            </Button>
          ))}
        </div>
      </section>
      <ConfirmDialog
        open={isClearPendingOpen}
        onOpenChange={setIsClearPendingOpen}
        title="Clear pending offers?"
        description={`Remove ${pendingQueuedCount} queued, unanalyzed ${pendingQueuedCount === 1 ? "offer" : "offers"} from the analysis list? Already analyzed offers will stay on the list.`}
        confirmLabel="Clear pending"
        onConfirm={onClearPending}
      />
    </div>
  );
}
