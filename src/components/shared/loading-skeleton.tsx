import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function AnalyticsSkeleton() {
  return (
    <div
      role="status"
      className="grid grid-cols-2 gap-2 lg:grid-cols-5 lg:gap-3"
    >
      <span className="sr-only">Loading analytics</span>
      {Array.from({ length: 4 }, (_, index) => (
        <Card
          key={index}
          aria-hidden="true"
          className="min-h-28 gap-2 rounded-lg border px-3 py-3.5 ring-0 lg:min-h-32 lg:px-4"
        >
          <Skeleton className="h-4 w-3/4 max-w-28 motion-reduce:animate-none" />
          <Skeleton className="mt-1 h-8 w-12 motion-reduce:animate-none" />
          <Skeleton className="h-3 w-2/3 max-w-24 motion-reduce:animate-none" />
        </Card>
      ))}
      <Card
        aria-hidden="true"
        className="col-span-2 gap-2 rounded-lg border px-3 py-3.5 ring-0 lg:col-span-1 lg:px-4"
      >
        <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
        <div className="grid h-16 grid-rows-4 items-center">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={index}
              className="h-1.5 motion-reduce:animate-none"
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

export function OffersTableSkeleton() {
  return (
    <div role="status" className="divide-y rounded-lg border bg-card">
      <span className="sr-only">Loading job offers</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 md:grid-cols-[auto_minmax(0,2fr)_1fr_1fr_auto] md:gap-5"
        >
          <Skeleton className="size-4 motion-reduce:animate-none" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-3/4 max-w-52 motion-reduce:animate-none" />
            <Skeleton className="h-3 w-1/2 max-w-32 motion-reduce:animate-none" />
          </div>
          <Skeleton className="hidden h-3 w-3/4 max-w-24 motion-reduce:animate-none md:block" />
          <Skeleton className="hidden h-3 w-3/4 max-w-24 motion-reduce:animate-none md:block" />
          <Skeleton className="h-5 w-10 motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}
