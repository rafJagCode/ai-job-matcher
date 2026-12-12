import { DEFAULT_DECISION_PROMPT } from "@/features/analysis/constants";
import { OfferDecisionSchema } from "@/features/analysis/schemas";
import type { OfferDecision } from "@/features/analysis/types";
import { getOfferKey } from "@/features/offers/filtering";
import type { OfferKey } from "@/features/offers/types";
import { MOCK_OFFERS } from "./offers";

// Precomputed fit probabilities for DEFAULT_DECISION_PROMPT.
const probabilities: Partial<Record<OfferKey, number>> = {
  "justjoin:b3-consulting-poland-data-platform-developer-analyst-kafka--wroclaw-data": 0.19,
  "justjoin:red-global-sap-credit-management-consultant-gdansk-erp": 0.09,
  "justjoin:sopra-steria-devops-engineer-gitlab-ci-cd--katowice-devops-d02469b0": 0.17,
  "justjoin:netguru-senior-fullstack-engineer-node-js-python-typescript---freelance-poznan-javascript": 0.34,
  "justjoin:pzu-tech-s-a--lider-techniczny-nurtu-ai-cdp-k-m--warszawa-ai": 0.13,
  "justjoin:sii-senior-data-scientist---adtech-healthcare-f-m-x--wroclaw-ai": 0.11,
  "solidjobs:c2dff7dc-4e32-4278-9c2f-ff49c025abca": 0.08,
  "solidjobs:35db1c44-65c7-4006-8de5-64fa61e8a040": 0.13,
  "solidjobs:c3061d9e-fa11-4d8c-81ee-0f6ae6657858": 0.08,
  "solidjobs:10bcf305-4cba-49ca-bbfa-2861614c86b0": 0.08,
  "solidjobs:12f7c2c5-8448-42be-925d-376519be0d07": 0.08,
  "solidjobs:e0da8f60-762d-43f5-8a63-3e73c599d8ac": 0.14,
  "theprotocol:01000000-0234-0966-08b6-08df335eb049": 0.09,
  "theprotocol:01000000-62f1-fc6c-b695-08df3e3089d8": 0.29,
  "theprotocol:01000000-0234-0966-4c6a-08df34054268": 0.12,
  "theprotocol:01000000-62f1-fc6c-9d56-08df3dec37f7": 0.12,
  "theprotocol:01000000-4029-e663-ec0b-08df40b3f6e6": 0.15,
  "theprotocol:01000000-28bb-a8da-2927-08df3e39f6e7": 0.83,
};

export const DEMO_DECISIONS: Record<OfferKey, OfferDecision> =
  Object.fromEntries<OfferDecision>(
    MOCK_OFFERS.map((offer) => {
      const offerKey = getOfferKey(offer);
      const probability = probabilities[offerKey];

      if (probability === undefined) {
        throw new Error(`Missing demo decision for ${offerKey}`);
      }

      return [
        offerKey,
        OfferDecisionSchema.parse({
          offerKey,
          decision: probability >= 0.5 ? "pass" : "reject",
          probability,
          mode: "demo",
          modelId: "demo-simulated",
          decisionPrompt: DEFAULT_DECISION_PROMPT,
          cached: false,
          decidedAt: "2026-12-10T00:00:00.000Z",
        }),
      ];
    }),
  );
