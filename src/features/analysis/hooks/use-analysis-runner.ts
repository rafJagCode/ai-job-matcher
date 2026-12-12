"use client";

import { useContext } from "react";
import type { OfferKey } from "@/features/offers/types";
import {
  AnalysisRunnerContext,
  type UseAnalysisRunnerResult,
} from "../context/analysis-runner-context";

export type { UseAnalysisRunnerResult };

export function useAnalysisRunner(
  _activeOfferKeys?: OfferKey[],
): UseAnalysisRunnerResult {
  void _activeOfferKeys;
  const runner = useContext(AnalysisRunnerContext);
  if (!runner) {
    throw new Error(
      "useAnalysisRunner must be used within an AnalysisRunnerProvider.",
    );
  }
  return runner;
}
