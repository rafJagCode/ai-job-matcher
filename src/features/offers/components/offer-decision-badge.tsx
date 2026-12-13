import { CheckCircle2, XCircle } from "lucide-react";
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
  const Icon = passed ? CheckCircle2 : XCircle;

  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-xs font-medium whitespace-nowrap tabular-nums",
        passed
          ? "border-emerald-700/45 text-emerald-800 dark:border-emerald-400/45 dark:text-emerald-300"
          : "border-rose-700/35 text-rose-800 dark:border-rose-400/35 dark:text-rose-300",
      )}
    >
      <Icon aria-hidden="true" className="size-3 shrink-0" />
      {`${showLabel ? "AI Screening: " : ""}${passed ? "Pass" : "Reject"} · ${Math.round(decision.probability * 100)}%`}
    </span>
  );
}
