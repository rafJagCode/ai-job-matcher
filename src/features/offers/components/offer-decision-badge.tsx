import type { OfferDecision } from "@/features/analysis/types";
import { cn } from "@/lib/utils";

export function OfferDecisionBadge({
  decision,
  showLabel = false,
}: {
  decision: OfferDecision;
  showLabel?: boolean;
}) {
  const passed = decision.decision === "pass";

  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full border border-transparent px-2 font-mono text-[0.6875rem] whitespace-nowrap tabular-nums",
        passed
          ? "bg-emerald-100/70 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
          : "bg-rose-100/70 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300",
      )}
    >
      {`${showLabel ? "AI Screening: " : ""}${passed ? "Pass" : "Reject"} · ${Math.round(decision.probability * 100)}%`}
    </span>
  );
}
