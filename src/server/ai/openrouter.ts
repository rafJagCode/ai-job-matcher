import { z } from "zod";
import {
  AnalysisOutputSchema,
  OfferDecisionSchema,
} from "@/features/analysis/schemas";
import type {
  AnalysisOutput,
  OfferDecision,
  OpenRouterModelId,
} from "@/features/analysis/types";
import type { CanonicalOfferPayload } from "./hash";

export type OpenRouterErrorCode =
  | "INVALID_API_KEY"
  | "RATE_LIMITED"
  | "INSUFFICIENT_CREDITS"
  | "INVALID_RESPONSE"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR"
  | "ABORTED";

/** An OpenRouter failure with HTTP status and retry delay when available. */
export class OpenRouterError extends Error {
  readonly code: OpenRouterErrorCode;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    code: OpenRouterErrorCode,
    message: string,
    options?: { status?: number; retryAfterMs?: number },
  ) {
    super(message);
    this.name = "OpenRouterError";
    this.code = code;
    this.status = options?.status;
    this.retryAfterMs = options?.retryAfterMs;
  }
}

export type CallOpenRouterAnalysisInput = {
  apiKey: string;
  modelId: OpenRouterModelId;
  systemPrompt: string;
  userPrompt: string;
  offerPayload: CanonicalOfferPayload;
  signal?: AbortSignal;
};

export type CallOpenRouterDecisionInput = {
  apiKey: string;
  modelId: OpenRouterModelId;
  instructions: string;
  decisionPrompt: string;
  offerPayload: CanonicalOfferPayload;
  signal?: AbortSignal;
};

const nonEmptyString = { type: "string", minLength: 1 };
const stringList = { type: "array", items: nonEmptyString };
const analysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    matchScore: { type: "integer", minimum: 0, maximum: 100 },
    reasoning: nonEmptyString,
    strengths: stringList,
    gaps: stringList,
    uncertainties: stringList,
  },
  required: ["matchScore", "reasoning", "strengths", "gaps", "uncertainties"],
};

const CompletionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })),
});
const StrictAnalysisOutputSchema = AnalysisOutputSchema.strict();
const DecisionResponseSchema = z.object({
  answers: z.object({
    qualify: z.discriminatedUnion("type", [
      z.object({
        type: z.literal("noul"),
        noul: OfferDecisionSchema.shape.probability,
      }),
      z.object({ type: z.literal("refusal") }),
    ]),
  }),
});

function parseRetryAfter(header: string | null): number | undefined {
  const value = header?.trim() ?? "";
  if (/^\d+$/.test(value)) {
    const delay = Number(value) * 1000;
    return Number.isFinite(delay) ? delay : undefined;
  }

  const retryAt = /^[a-z]/i.test(value) ? Date.parse(value) : NaN;
  return Number.isFinite(retryAt)
    ? Math.max(0, retryAt - Date.now())
    : undefined;
}

function getResponseError(response: Response): OpenRouterError {
  const { status } = response;

  switch (status) {
    case 401:
    case 403:
      return new OpenRouterError(
        "INVALID_API_KEY",
        "OpenRouter rejected the API key.",
        { status },
      );
    case 402:
      return new OpenRouterError(
        "INSUFFICIENT_CREDITS",
        "The OpenRouter account has insufficient credits.",
        { status },
      );
    case 429:
      return new OpenRouterError(
        "RATE_LIMITED",
        "OpenRouter rate limit reached.",
        {
          status,
          retryAfterMs: parseRetryAfter(response.headers.get("Retry-After")),
        },
      );
    default:
      return new OpenRouterError(
        "UPSTREAM_ERROR",
        "OpenRouter could not complete the request.",
        { status },
      );
  }
}

/**
 * Requests a structured analysis using the response JSON schema and validates
 * the result against AnalysisOutputSchema. Sends the API key only in the
 * authorization header and keeps it out of errors and logs.
 *
 * Rejects with OpenRouterError for cancellation, network or upstream failures,
 * and absent, malformed, or schema-invalid output. Maps authentication, credit,
 * and rate-limit failures to their specific codes and includes the response
 * status or rate-limit retry delay when available.
 */
export async function callOpenRouterAnalysis(
  input: CallOpenRouterAnalysisInput,
): Promise<AnalysisOutput> {
  return postOpenRouter(
    "https://openrouter.ai/api/v1/chat/completions",
    input,
    {
      model: input.modelId,
      messages: [
        { role: "system", content: input.systemPrompt },
        {
          role: "user",
          content: `${input.userPrompt}\n\nJob offer (JSON):\n${JSON.stringify(input.offerPayload)}`,
        },
      ],
      provider: { require_parameters: true },
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "job_match_analysis",
          strict: true,
          schema: analysisJsonSchema,
        },
      },
    },
    "OpenRouter returned an invalid analysis response.",
    (body) => {
      const completion = CompletionSchema.safeParse(body);
      const content = completion.success
        ? completion.data.choices[0]?.message.content.trim()
        : undefined;
      if (!content) {
        return undefined;
      }

      const fencedContent = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(content);
      const parsed: unknown = JSON.parse(fencedContent?.[1] ?? content);
      const result = StrictAnalysisOutputSchema.safeParse(parsed);
      return result.success ? result.data : undefined;
    },
  );
}

export async function callOpenRouterDecision(
  input: CallOpenRouterDecisionInput,
): Promise<Pick<OfferDecision, "decision" | "probability">> {
  return postOpenRouter(
    "https://openrouter.ai/api/alpha/decisions",
    input,
    {
      model: input.modelId,
      state: {
        screening_criteria: input.decisionPrompt,
        offer: input.offerPayload,
      },
      questions: {
        qualify: {
          type: "noul",
          instructions: input.instructions,
          criteria: {
            true: "The job role, tech stack, and core requirements match the candidate's screening criteria.",
            false:
              "The job role, domain, tech stack, or requirements do not match the candidate's screening criteria.",
          },
        },
      },
    },
    "OpenRouter returned an invalid decision response.",
    (body) => {
      const parsed = DecisionResponseSchema.safeParse(body);
      if (!parsed.success || parsed.data.answers.qualify.type === "refusal") {
        return undefined;
      }

      const probability = parsed.data.answers.qualify.noul;
      return { decision: probability >= 0.5 ? "pass" : "reject", probability };
    },
  );
}

async function postOpenRouter<T>(
  url: string,
  input: { apiKey: string; signal?: AbortSignal },
  body: object,
  invalidResponseMessage: string,
  parseResponse: (body: unknown) => T | undefined,
): Promise<T> {
  let status: number | undefined;

  try {
    const response = await fetch(url, {
      method: "POST",
      cache: "no-store",
      redirect: "manual",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer":
          process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        "X-Title": "AI Job Matcher",
      },
      signal: input.signal,
      body: JSON.stringify(body),
    });
    status = response.status;

    if (!response.ok) {
      throw getResponseError(response);
    }

    const result = parseResponse(await response.json());
    if (result !== undefined) {
      return result;
    }

    throw new OpenRouterError("INVALID_RESPONSE", invalidResponseMessage, {
      status,
    });
  } catch (error) {
    if (error instanceof OpenRouterError) {
      throw error;
    }

    if (
      input.signal?.aborted ||
      (typeof error === "object" &&
        error !== null &&
        "name" in error &&
        error.name === "AbortError")
    ) {
      throw new OpenRouterError(
        "ABORTED",
        "The OpenRouter request was cancelled.",
        { status },
      );
    }

    if (error instanceof SyntaxError) {
      throw new OpenRouterError("INVALID_RESPONSE", invalidResponseMessage, {
        status,
      });
    }

    throw new OpenRouterError("NETWORK_ERROR", "Could not reach OpenRouter.", {
      status,
    });
  }
}
