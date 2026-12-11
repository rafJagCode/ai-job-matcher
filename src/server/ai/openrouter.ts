import type {
  AnalysisOutput,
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
  void input;
  throw new Error("Not implemented");
}
