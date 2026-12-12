import type { OpenRouterModelCatalogItem } from "./types";

export const ANALYSIS_SCHEMA_VERSION = "v1";
export const DECISION_SCHEMA_VERSION = "v1";

export const DEFAULT_ANALYSIS_CONCURRENCY = 3;
export const MAX_ANALYSIS_CONCURRENCY = 5;

export const DEFAULT_OPENROUTER_MODEL_ID = "openai/gpt-4o-mini";
export const DEFAULT_DECISION_MODEL_ID = "google/gemini-decision-1";

export const OPENROUTER_MODEL_IDS = [
  "openai/gpt-4o-mini",
  "openai/gpt-4.1-mini",
  "google/gemini-2.0-flash-001",
] as const;

export const OPENROUTER_MODELS = [
  {
    id: OPENROUTER_MODEL_IDS[0],
    label: "GPT-4o mini",
    description: "OpenAI's compact GPT-4o model for everyday analysis.",
  },
  {
    id: OPENROUTER_MODEL_IDS[1],
    label: "GPT-4.1 mini",
    description:
      "OpenAI's compact GPT-4.1 model for detailed instruction following.",
  },
  {
    id: OPENROUTER_MODEL_IDS[2],
    label: "Gemini 2.0 Flash",
    description: "Google's Gemini 2.0 model designed for fast responses.",
  },
];

export const DEFAULT_ANALYSIS_MODELS: OpenRouterModelCatalogItem[] = [
  {
    id: DEFAULT_OPENROUTER_MODEL_ID,
    name: "OpenAI: GPT-4o-mini",
    description: "OpenAI's compact GPT-4o model for everyday analysis.",
    pricingPrompt: "0.00000015",
    pricingCompletion: "0.0000006",
  },
  {
    id: "google/gemini-3.1-flash-lite",
    name: "Google: Gemini 3.1 Flash Lite",
    description:
      "Google's lightweight Gemini model for fast structured output.",
    pricingPrompt: "0.00000025",
    pricingCompletion: "0.0000015",
  },
  {
    id: "nvidia/nemotron-3.5-super-vl:free",
    name: "NVIDIA: Nemotron 3.5 Super VL",
    description: "NVIDIA's multimodal Nemotron model on a free endpoint.",
    pricingPrompt: "0",
    pricingCompletion: "0",
  },
];

export const DEFAULT_DECISION_MODELS: OpenRouterModelCatalogItem[] = [
  {
    id: DEFAULT_DECISION_MODEL_ID,
    name: "Google: Gemini Decision 1",
    description: "Google's model for structured decisions with probabilities.",
    pricingPrompt: "0.0000001",
    pricingCompletion: "0",
  },
  {
    id: "openai/gpt-6-luna-decisions",
    name: "OpenAI: GPT-6 Luna Decisions",
    description: "OpenAI's Luna model for structured decisions.",
    pricingPrompt: "0.0000001",
    pricingCompletion: "0",
  },
  {
    id: "typesafe/jev-1.14",
    name: "Typesafe: JEV 1.14",
    description: "Typesafe's low-latency model for structured decisions.",
    pricingPrompt: "0.000000042",
    pricingCompletion: "0",
  },
];

export const FIXED_SYSTEM_PROMPT = `Evaluate the job offer against the candidate's skills, experience, and preferences in the user prompt.
Compare the required technologies with the candidate's skills and consider how skills in adjacent tools or frameworks may transfer. Assess the required experience level, the nature of the project, and the tech stack against the candidate's criteria.
Return a structured result with matchScore, reasoning, strengths, gaps, and uncertainties. Summarize the main factors in reasoning, identify explicit skill or experience gaps, and record missing or ambiguous offer details as uncertainties. Do not invent missing offer information.
matchScore must be an integer from 0 to 100 and represents fit to the candidate's criteria, not the probability of receiving a job offer.`;

export const DEFAULT_USER_PROMPT = `I'm a mid-level frontend developer with three years of experience building web apps with React, Next.js, and TypeScript. I also work with Tailwind CSS, REST APIs, and component testing. I prefer remote roles and product teams building accessible web apps with a modern React stack.`;

export const DEFAULT_DECISION_PROMPT = `Pass frontend roles suited to a mid-level React and TypeScript developer, including roles that use Next.js. Reject roles that focus on unrelated work or require an incompatible core stack or seniority. Pass ambiguous offers for further analysis.`;
