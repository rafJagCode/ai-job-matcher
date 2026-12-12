import { ChevronLeft, ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";

type TablePaginationProps = {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
};

export function TablePagination({
  page,
  pageSize,
  totalCount,
  onPageChange,
  itemLabel = "offers",
}: TablePaginationProps) {
  const pageCount = Math.ceil(totalCount / pageSize);
  const first = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, totalCount);
  const windowStart = Math.max(1, Math.min(page - 1, pageCount - 2));
  const visiblePages = [
    ...new Set([1, windowStart, windowStart + 1, windowStart + 2, pageCount]),
  ].filter((number) => number > 0 && number <= pageCount);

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
        {itemLabel}
      </p>
      <nav
        aria-label={`${itemLabel.charAt(0).toUpperCase()}${itemLabel.slice(1)} pagination`}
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
