import type { OfferKey } from "@/features/offers/types";
import { DEMO_ANALYSES } from "@/mocks/demo-analyses";
import { DEMO_DECISIONS } from "@/mocks/demo-decisions";
import type { OfferAnalysis, OfferDecision } from "./types";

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
  await waitForSimulation(options?.delayMs ?? 500, options?.signal);

  const analysis = DEMO_ANALYSES[offerKey];
  if (!analysis) throw new Error(`Missing demo analysis for ${offerKey}`);

  return {
    ...structuredClone(analysis),
    mode: "demo",
    cached: false,
    analyzedAt: new Date().toISOString(),
  };
}

export async function runDemoOfferDecisionSimulation(
  offerKey: OfferKey,
  options?: DemoSimulationOptions,
): Promise<OfferDecision> {
  await waitForSimulation(options?.delayMs ?? 250, options?.signal);

  const decision = DEMO_DECISIONS[offerKey];
  if (!decision) throw new Error(`Missing demo decision for ${offerKey}`);

  return {
    ...decision,
    mode: "demo",
    cached: false,
    decidedAt: new Date().toISOString(),
  };
}

async function waitForSimulation(delayMs: number, signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);

    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}
