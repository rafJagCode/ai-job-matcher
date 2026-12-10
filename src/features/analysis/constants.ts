export const ANALYSIS_SCHEMA_VERSION = "v1";

export const DEFAULT_ANALYSIS_CONCURRENCY = 3;
export const MAX_ANALYSIS_CONCURRENCY = 5;

export const OPENROUTER_MODEL_IDS = [
  "openai/gpt-4o-mini",
  "openai/gpt-4.1-mini",
  "google/gemini-2.0-flash-001",
] as const;

export const DEFAULT_OPENROUTER_MODEL_ID = "openai/gpt-4o-mini";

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

export const FIXED_SYSTEM_PROMPT = `Evaluate the job offer against the candidate's skills, experience, and preferences in the user prompt.
Compare the required technologies with the candidate's skills and consider how skills in adjacent tools or frameworks may transfer. Assess the required experience level, the nature of the project, and the tech stack against the candidate's criteria.
Return a structured result with matchScore, reasoning, strengths, gaps, and uncertainties. Summarize the main factors in reasoning, identify explicit skill or experience gaps, and record missing or ambiguous offer details as uncertainties. Do not invent missing offer information.
matchScore must be an integer from 0 to 100 and represents fit to the candidate's criteria, not the probability of receiving a job offer.`;

export const DEFAULT_USER_PROMPT = `I'm a mid-level frontend developer with three years of experience building web apps with React, Next.js, and TypeScript. I also work with Tailwind CSS, REST APIs, and component testing. I prefer remote roles and product teams building accessible web apps with a modern React stack.`;
