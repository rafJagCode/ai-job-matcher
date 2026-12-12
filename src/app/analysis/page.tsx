import { Suspense } from "react";
import { OffersTableSkeleton } from "@/components/shared/loading-skeleton";
import { AnalysisWorkspace } from "@/features/analysis/components/analysis-workspace";

export default function AnalysisPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-7xl px-[1.125rem] py-7 sm:px-4 md:px-6 lg:px-10">
          <OffersTableSkeleton />
        </main>
      }
    >
      <AnalysisWorkspace />
    </Suspense>
  );
}
