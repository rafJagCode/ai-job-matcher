import type { OfferKey } from "@/features/offers/types";
import type { OfferAnalysis } from "./types";

export type DemoSimulationOptions = {
  delayMs?: number;
  signal?: AbortSignal;
};

/**
 * Simulates an asynchronous delay and resolves with the precomputed result for
 * the offer key. Uses only DEMO_ANALYSES fixtures, with no LLM or Live cache
 * calls. The delayMs option overrides the simulated delay. Rejects if the
 * offer has no fixture or the optional signal is aborted.
 */
export async function runDemoOfferSimulation(
  offerKey: OfferKey,
  options?: DemoSimulationOptions,
): Promise<OfferAnalysis> {
  void offerKey;
  void options;
  throw new Error("Not implemented");
}
