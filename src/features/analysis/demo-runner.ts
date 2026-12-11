import type { OfferKey } from "@/features/offers/types";
import { DEMO_ANALYSES } from "@/mocks/demo-analyses";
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
  const signal = options?.signal;
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, options?.delayMs ?? 500);

    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });

  const analysis = DEMO_ANALYSES[offerKey];
  if (!analysis) throw new Error(`Missing demo analysis for ${offerKey}`);

  return {
    ...structuredClone(analysis),
    mode: "demo",
    cached: false,
    analyzedAt: new Date().toISOString(),
  };
}
